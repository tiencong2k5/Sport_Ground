import { Injectable } from '@nestjs/common';
import { BookingStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { FieldsService } from './fields.service';
import {
  CLOSE_MINUTE,
  OPEN_MINUTE,
  SLOT_MINUTES,
  addDays,
  buildDaySlots,
  minuteToTime,
  vnDateString,
  vnDateTime,
} from './schedule';

export type SlotStatus = 'available' | 'booked' | 'past';

/** Các trạng thái đơn đang chiếm khung giờ */
export const OCCUPYING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
];

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fields: FieldsService,
  ) {}

  async getGrid(fieldId: string, query: AvailabilityQueryDto, now = new Date()) {
    const field = await this.fields.findById(fieldId);
    const from = query.from ?? vnDateString(now);
    const days = query.days ?? 7;
    const rangeStart = vnDateTime(from, 0);
    const rangeEnd = vnDateTime(addDays(from, days), 0);

    const bookings = await this.prisma.booking.findMany({
      where: {
        fieldId: field.id,
        status: { in: OCCUPYING_STATUSES },
        startAt: { lt: rangeEnd },
        endAt: { gt: rangeStart },
      },
      select: { startAt: true, endAt: true },
    });

    const slotPrice = Math.round((field.pricePerHour * SLOT_MINUTES) / 60);

    return {
      fieldId: field.id,
      from,
      days,
      openTime: minuteToTime(OPEN_MINUTE),
      closeTime: minuteToTime(CLOSE_MINUTE),
      slotMinutes: SLOT_MINUTES,
      grid: Array.from({ length: days }, (_, index) => {
        const date = addDays(from, index);
        return {
          date,
          slots: buildDaySlots(date).map((slot) => {
            let status: SlotStatus = 'available';
            if (slot.startAt <= now) {
              status = 'past';
            } else if (
              bookings.some(
                (booking) =>
                  booking.startAt < slot.endAt && booking.endAt > slot.startAt,
              )
            ) {
              status = 'booked';
            }
            return { ...slot, status, price: slotPrice };
          }),
        };
      }),
    };
  }
}
