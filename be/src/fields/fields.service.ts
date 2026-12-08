import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityService } from '../owner/availability/availability.service';
import {
  addDays,
  formatMinute,
  isValidDateString,
} from '../owner/common/vn-time';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { SearchFieldsDto } from './dto/search-fields.dto';
import { TimeRange, toTimeRange } from './time-range';

const activeBookingStatuses = [BookingStatus.PENDING, BookingStatus.CONFIRMED];
const fieldDetails = {
  complex: true,
  sportType: true,
  images: { orderBy: [{ displayOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
  pricingRules: { where: { status: 'ACTIVE' }, orderBy: { priority: 'desc' as const } },
};

@Injectable()
export class FieldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
  ) {}

  async findAll() {
    const fields = await this.prisma.sportField.findMany({
      where: { isActive: true, complex: { status: 'ACTIVE' } },
      include: fieldDetails,
      orderBy: { name: 'asc' },
    });
    return fields.map((field) => this.toPublicField(field));
  }

  async search(query: SearchFieldsDto) {
    const range = toTimeRange(query.date, query.startTime, query.endTime);
    let fields = await this.prisma.sportField.findMany({
      where: this.buildSearchWhere(query, range),
      include: fieldDetails,
      orderBy: [{ complex: { province: 'asc' } }, { name: 'asc' }],
    });

    if (range && query.date) {
      const schedules = await Promise.all(
        fields.map((field) =>
          this.availability.getSchedule(field.id, query.date!, query.date!),
        ),
      );
      fields = fields.filter((_, index) => {
        const slots = schedules[index][0]?.slots ?? [];
        const requestedSlots = slots.filter((slot) => {
          const slotStart = new Date(slot.startAt);
          const slotEnd = new Date(slot.endAt);
          return slotStart >= range.startAt && slotEnd <= range.endAt;
        });
        return (
          requestedSlots.length > 0 &&
          requestedSlots[0].startAt === range.startAt.toISOString() &&
          requestedSlots[requestedSlots.length - 1].endAt ===
            range.endAt.toISOString() &&
          requestedSlots.every((slot) => slot.status === 'available') &&
          requestedSlots.every(
            (slot, index) =>
              index === 0 || slot.startAt === requestedSlots[index - 1].endAt,
          )
        );
      });
    }

    const quantity = query.quantity ?? 1;
    if (quantity <= 1) return fields.map((field) => this.toPublicField(field));

    const groupSizes = new Map<string, number>();
    for (const field of fields) {
      const key = `${field.complexId}|${field.sportTypeId}`;
      groupSizes.set(key, (groupSizes.get(key) ?? 0) + 1);
    }
    return fields
      .filter((field) => (groupSizes.get(`${field.complexId}|${field.sportTypeId}`) ?? 0) >= quantity)
      .map((field) => this.toPublicField(field));
  }

  async getFilterOptions() {
    const [sportTypes, complexes] = await Promise.all([
      this.prisma.sportType.findMany({
        where: { status: 'ACTIVE' },
        select: { name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.courtComplex.findMany({
        where: { status: 'ACTIVE', fields: { some: { isActive: true } } },
        select: { province: true, district: true },
        distinct: ['province', 'district'],
      }),
    ]);

    return {
      sportTypes: sportTypes.map((item) => item.name),
      areas: [...new Set(complexes.flatMap(({ province, district }) => [province, district]).filter(
        (area): area is string => Boolean(area),
      ))].sort(),
    };
  }

  async findById(id: string) {
    const field = await this.prisma.sportField.findFirst({
      where: { id, isActive: true, complex: { status: 'ACTIVE' } },
      include: fieldDetails,
    });
    if (!field) throw new NotFoundException('Field not found');
    const rating = await this.prisma.review.aggregate({
      where: { complexId: field.complexId, status: 'VISIBLE' },
      _avg: { rating: true },
      _count: { _all: true },
    });
    return {
      ...this.toPublicField(field),
      rating: { average: rating._avg.rating, count: rating._count._all },
    };
  }

  async getAvailability(id: string, query: AvailabilityQueryDto) {
    await this.findById(id);
    const from = query.from ?? this.todayInVietnam();
    const days = query.days ?? 7;
    if (!isValidDateString(from)) {
      throw new BadRequestException('Ngày xem lịch không hợp lệ');
    }
    const to = addDays(from, days - 1);
    const schedule = await this.availability.getSchedule(id, from, to);
    const firstOpenDay = schedule.find((day) => day.openMinute !== null);
    const firstSlot = schedule.find((day) => day.slots.length > 0)?.slots[0];
    return {
      fieldId: id,
      from,
      days,
      openTime: firstOpenDay?.openMinute === null || firstOpenDay?.openMinute === undefined
        ? null
        : formatMinute(firstOpenDay.openMinute),
      closeTime: firstOpenDay?.closeMinute === null || firstOpenDay?.closeMinute === undefined
        ? null
        : formatMinute(firstOpenDay.closeMinute),
      slotMinutes: firstSlot ? firstSlot.endMinute - firstSlot.startMinute : null,
      grid: schedule.map((day) => ({
        date: day.date,
        slots: day.slots.map((slot) => ({
          startTime: formatMinute(slot.startMinute),
          endTime: formatMinute(slot.endMinute),
          startAt: slot.startAt,
          endAt: slot.endAt,
          status: slot.status === 'available'
            ? 'available'
            : slot.status === 'held'
              ? 'held'
              : slot.status === 'past'
                ? 'past'
                : slot.status === 'blocked'
                  ? 'maintenance'
                : 'booked',
          price: slot.price,
        })),
      })),
    };
  }

  private todayInVietnam() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  }

  private toPublicField(
    field: Prisma.SportFieldGetPayload<{ include: typeof fieldDetails }>,
  ) {
    const { images, ...publicField } = field;
    const prices = field.pricingRules.map((rule) => Number(rule.pricePerHour));
    return {
      ...publicField,
      sportType: field.sportType.name,
      imageUrls: images.map(({ imageUrl }) => imageUrl),
      pricingRules: field.pricingRules.map((rule) => ({
        ...rule,
        pricePerHour: Number(rule.pricePerHour),
      })),
      location: [field.complex.address, field.complex.district, field.complex.province]
        .filter(Boolean)
        .join(', '),
      pricePerHour: prices.length ? Math.min(...prices) : null,
    };
  }

  private buildSearchWhere(
    query: SearchFieldsDto,
    range?: TimeRange,
  ): Prisma.SportFieldWhereInput {
    return {
      isActive: true,
      complex: {
        status: 'ACTIVE',
        ...(query.area
          ? {
              OR: [
                { province: { contains: query.area, mode: 'insensitive' } },
                { district: { contains: query.area, mode: 'insensitive' } },
                { address: { contains: query.area, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      ...(query.sportType
        ? { sportType: { name: { equals: query.sportType, mode: 'insensitive' } } }
        : {}),
      ...(range
        ? {
            bookings: {
              none: {
                status: { in: activeBookingStatuses },
                startAt: { lt: range.endAt },
                endAt: { gt: range.startAt },
              },
            },
            blocks: {
              none: {
                status: 'ACTIVE',
                startAt: { lt: range.endAt },
                endAt: { gt: range.startAt },
              },
            },
            bookingHolds: {
              none: {
                status: 'ACTIVE',
                expiresAt: { gt: new Date() },
                startAt: { lt: range.endAt },
                endAt: { gt: range.startAt },
              },
            },
          }
        : {}),
    };
  }
}
