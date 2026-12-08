import { Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SearchFieldsDto } from './dto/search-fields.dto';
import { TimeRange, toTimeRange } from './time-range';

const activeBookingStatuses = [BookingStatus.PENDING, BookingStatus.CONFIRMED];
const fieldDetails = {
  complex: true,
  sportType: true,
  pricingRules: { where: { status: 'ACTIVE' }, orderBy: { priority: 'desc' as const } },
};

@Injectable()
export class FieldsService {
  constructor(private readonly prisma: PrismaService) {}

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
    const fields = await this.prisma.sportField.findMany({
      where: this.buildSearchWhere(query, range),
      include: fieldDetails,
      orderBy: [{ complex: { province: 'asc' } }, { name: 'asc' }],
    });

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
        where: { status: 'ACTIVE', fields: { some: { isActive: true, complex: { status: 'ACTIVE' } } } },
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
    return this.toPublicField(field);
  }

  private toPublicField(
    field: Prisma.SportFieldGetPayload<{ include: typeof fieldDetails }>,
  ) {
    const prices = field.pricingRules.map((rule) => Number(rule.pricePerHour));
    return {
      ...field,
      sportType: field.sportType.name,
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
