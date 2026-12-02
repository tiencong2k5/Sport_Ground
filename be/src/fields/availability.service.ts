import { Injectable } from '@nestjs/common';
import { BookingStatus } from '../generated/prisma/client';
import {
  occupyingBookingWhere,
  overlapsWhere,
} from '../bookings/booking-occupancy';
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

export type SlotStatus = 'available' | 'held' | 'booked' | 'past';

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
        ...occupyingBookingWhere(now),
        ...overlapsWhere(rangeStart, rangeEnd),
      },
      select: { startAt: true, endAt: true, status: true },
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
            const overlapping = bookings.filter(
              (booking) =>
                booking.startAt < slot.endAt && booking.endAt > slot.startAt,
            );
            if (slot.startAt <= now) {
              status = 'past';
            } else if (
              overlapping.some((booking) => booking.status !== BookingStatus.HOLD)
            ) {
              status = 'booked';
            } else if (overlapping.length > 0) {
              status = 'held';
            }
            return { ...slot, status, price: slotPrice };
          }),
        };
      }),
    };
  }
}
