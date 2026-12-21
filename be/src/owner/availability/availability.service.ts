import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, HoldStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  addDays,
  dayOfWeekOf,
  formatMinute,
  isValidDateString,
  toVnParts,
  vnDateMinuteToInstant,
} from '../common/vn-time';
import {
  calculatePrice,
  timeRangeEndMinute,
  timeToMinute,
} from '../pricing/price-calculator';

export const ACTIVE_BOOKING_STATUSES = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
];

export type SlotStatus = 'available' | 'pending' | 'booked' | 'blocked' | 'held' | 'past';

export interface Slot {
  startAt: string;
  endAt: string;
  startMinute: number;
  endMinute: number;
  label: string;
  status: SlotStatus;
  price: number | null;
  bookingId?: string;
  blockId?: string;
  blockReason?: string | null;
}

export interface DaySchedule {
  date: string;
  dayOfWeek: number;
  isClosed: boolean;
  openMinute: number | null;
  closeMinute: number | null;
  slots: Slot[];
}

const MAX_RANGE_DAYS = 31;
type Db = PrismaService | Prisma.TransactionClient;

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  async getSchedule(
    fieldId: string,
    from: string,
    to: string,
    options: { includeBookingIds?: boolean } = {},
  ): Promise<DaySchedule[]> {
    const schedules = await this.getSchedules([fieldId], from, to, options);
    const result = schedules.get(fieldId);
    if (!result) throw new NotFoundException('Không tìm thấy sân');
    return result;
  }

  async getSchedules(
    fieldIds: string[],
    from: string,
    to: string,
    options: { includeBookingIds?: boolean } = {},
  ): Promise<Map<string, DaySchedule[]>> {
    if (!isValidDateString(from) || !isValidDateString(to) || to < from) {
      throw new BadRequestException('Khoảng ngày không hợp lệ');
    }
    const dates: string[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      dates.push(date);
      if (dates.length > MAX_RANGE_DAYS) {
        throw new BadRequestException(`Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày một lần`);
      }
    }

    const uniqueFieldIds = [...new Set(fieldIds)];
    if (!uniqueFieldIds.length) return new Map();

    const fields = await this.prisma.sportField.findMany({
      where: { id: { in: uniqueFieldIds } },
      include: { complex: true, operatingHours: true, pricingRules: true },
    });
    const fieldById = new Map(fields.filter((field) => field.complex).map((field) => [field.id, field]));
    if (fieldById.size !== uniqueFieldIds.length) {
      if (uniqueFieldIds.length === 1) throw new NotFoundException('Không tìm thấy sân');
      throw new NotFoundException('Không tìm thấy một hoặc nhiều sân');
    }

    const rangeStart = vnDateMinuteToInstant(from, 0);
    const rangeEnd = vnDateMinuteToInstant(addDays(to, 1), 0);
    const [bookings, blocks, holds] = await Promise.all([
      this.prisma.booking.findMany({
        where: {
          fieldId: { in: uniqueFieldIds },
          status: { in: ACTIVE_BOOKING_STATUSES },
          startAt: { lt: rangeEnd },
          endAt: { gt: rangeStart },
        },
        select: { id: true, fieldId: true, startAt: true, endAt: true, status: true },
      }),
      this.prisma.courtBlock.findMany({
        where: {
          fieldId: { in: uniqueFieldIds },
          status: 'ACTIVE',
          startAt: { lt: rangeEnd },
          endAt: { gt: rangeStart },
        },
        select: { id: true, fieldId: true, startAt: true, endAt: true, reason: true },
      }),
      this.prisma.bookingHold.findMany({
        where: {
          fieldId: { in: uniqueFieldIds },
          status: HoldStatus.ACTIVE,
          expiresAt: { gt: new Date() },
          startAt: { lt: rangeEnd },
          endAt: { gt: rangeStart },
        },
        select: { id: true, fieldId: true, startAt: true, endAt: true },
      }),
    ]);

    const now = new Date();
    const result = new Map<string, DaySchedule[]>();
    for (const fieldId of uniqueFieldIds) {
      const field = fieldById.get(fieldId)!;
      const fieldBookings = bookings.filter((item) => item.fieldId === fieldId);
      const fieldBlocks = blocks.filter((item) => item.fieldId === fieldId);
      const fieldHolds = holds.filter((item) => item.fieldId === fieldId);
      result.set(fieldId, dates.map((date) => {
      const dayOfWeek = dayOfWeekOf(date);
      const hours = field.operatingHours.find((item) => item.dayOfWeek === dayOfWeek);
      if (!hours || hours.isClosed) {
        return { date, dayOfWeek, isClosed: true, openMinute: null, closeMinute: null, slots: [] };
      }
      const openMinute = timeToMinute(hours.openTime);
      const closeMinute = timeRangeEndMinute(hours.closeTime);
      const slots: Slot[] = [];
      for (
        let minute = openMinute;
        minute + hours.slotDuration <= closeMinute;
        minute += hours.slotDuration
      ) {
        const startAt = vnDateMinuteToInstant(date, minute);
        const endAt = vnDateMinuteToInstant(date, minute + hours.slotDuration);
        const block = fieldBlocks.find((item) => item.startAt < endAt && item.endAt > startAt);
        const booking = fieldBookings.find((item) => item.startAt < endAt && item.endAt > startAt);
        const hold = fieldHolds.find((item) => item.startAt < endAt && item.endAt > startAt);

        let status: SlotStatus = 'available';
        if (block) status = 'blocked';
        else if (booking) status = booking.status === BookingStatus.CONFIRMED ? 'booked' : 'pending';
        else if (hold) status = 'held';
        else if (startAt < now) status = 'past';

        slots.push({
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          startMinute: minute,
          endMinute: minute + hours.slotDuration,
          label: `${formatMinute(minute)}–${formatMinute(minute + hours.slotDuration)}`,
          status,
          price: this.tryCalculatePrice(field.pricingRules, startAt, endAt),
          ...(options.includeBookingIds && booking && !block ? { bookingId: booking.id } : {}),
          ...(block ? { blockId: block.id, blockReason: block.reason } : {}),
        });
      }
      return {
        date,
        dayOfWeek,
        isClosed: false,
        openMinute,
        closeMinute,
        slots,
      };
      }));
    }
    return result;
  }

  async assertBookable(
    fieldId: string,
    startAt: Date,
    endAt: Date,
    db: Db = this.prisma,
  ) {
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    if (startAt < new Date()) throw new BadRequestException('Không thể đặt khung giờ đã qua');

    const field = await db.sportField.findUnique({
      where: { id: fieldId },
      include: { complex: true, operatingHours: true },
    });
    if (!field || !field.isActive) throw new NotFoundException('Không tìm thấy sân');
    if (field.complex.status !== 'ACTIVE') {
      throw new BadRequestException('Cụm sân đang ngừng hoạt động');
    }

    const start = toVnParts(startAt);
    const end = toVnParts(endAt);
    const endMinute =
      end.date === start.date ? end.minute : end.minute === 0 ? 24 * 60 : -1;
    if (endMinute < 0 || (end.date !== start.date && end.date !== addDays(start.date, 1))) {
      throw new BadRequestException('Một đơn đặt chỉ được nằm trong một ngày');
    }
    const hours = field.operatingHours.find((item) => item.dayOfWeek === start.dayOfWeek);
    if (!hours || hours.isClosed) throw new BadRequestException('Sân nghỉ vào ngày này');
    const openMinute = timeToMinute(hours.openTime);
    const closeMinute = timeRangeEndMinute(hours.closeTime);
    if (start.minute < openMinute || endMinute > closeMinute) {
      throw new BadRequestException(
        `Sân chỉ mở từ ${formatMinute(openMinute)} đến ${formatMinute(closeMinute)}`,
      );
    }
    if (
      (start.minute - openMinute) % hours.slotDuration !== 0 ||
      (endMinute - openMinute) % hours.slotDuration !== 0
    ) {
      throw new BadRequestException(`Thời gian đặt phải theo khung ${hours.slotDuration} phút`);
    }

    const [block, booking, hold] = await Promise.all([
      db.courtBlock.findFirst({
        where: {
          fieldId,
          status: 'ACTIVE',
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: { reason: true },
      }),
      db.booking.findFirst({
        where: {
          fieldId,
          status: { in: ACTIVE_BOOKING_STATUSES },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: { id: true },
      }),
      db.bookingHold.findFirst({
        where: {
          fieldId,
          status: HoldStatus.ACTIVE,
          expiresAt: { gt: new Date() },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: { id: true },
      }),
    ]);
    if (block) {
      throw new BadRequestException(
        `Sân đang bảo trì trong khung giờ này${block.reason ? `: ${block.reason}` : ''}`,
      );
    }
    if (booking || hold) throw new ConflictException('Sân đã có lượt đặt trong khung giờ này');
    return { slotDuration: hours.slotDuration };
  }

  private tryCalculatePrice(
    pricingRules: {
      dayOfWeek: number | null;
      startTime: Date;
      endTime: Date;
      pricePerHour: Prisma.Decimal;
      name: string;
      priority: number;
      status: string;
      effectiveFrom: Date | null;
      effectiveTo: Date | null;
    }[],
    startAt: Date,
    endAt: Date,
  ): number | null {
    if (!pricingRules.length) return null;
    try {
      return calculatePrice(
        pricingRules.map((rule) => ({
          dayOfWeek: rule.dayOfWeek,
          startMinute: timeToMinute(rule.startTime),
          endMinute: timeRangeEndMinute(rule.endTime),
          pricePerHour: Number(rule.pricePerHour),
          name: rule.name,
          priority: rule.priority,
          status: rule.status,
          effectiveFrom: rule.effectiveFrom?.toISOString().slice(0, 10) ?? null,
          effectiveTo: rule.effectiveTo?.toISOString().slice(0, 10) ?? null,
        })),
        startAt,
        endAt,
      ).totalPrice;
    } catch (error) {
      if (error instanceof BadRequestException) return null;
      throw error;
    }
  }
}
