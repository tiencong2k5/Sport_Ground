import { Injectable } from '@nestjs/common';
import { AvailabilityService as OwnerAvailabilityService } from '../owner/availability/availability.service';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { FieldsService } from './fields.service';
import {
  CLOSE_MINUTE,
  OPEN_MINUTE,
  SLOT_MINUTES,
  addDays,
  minuteToTime,
  vnDateString,
} from './schedule';

export type SlotStatus = 'available' | 'held' | 'booked' | 'past';

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly availability: OwnerAvailabilityService,
    private readonly fields: FieldsService,
  ) {}

  async getGrid(fieldId: string, query: AvailabilityQueryDto, now = new Date()) {
    const field = await this.fields.findById(fieldId);
    const from = query.from ?? vnDateString(now);
    const days = query.days ?? 7;
    const schedule = await this.availability.getSchedule(field.id, from, addDays(from, days - 1));
    const firstDay = schedule.find((day) => day.slots.length > 0);

    return {
      fieldId: field.id,
      from,
      days,
      openTime: minuteToTime(firstDay?.openMinute ?? OPEN_MINUTE),
      closeTime: minuteToTime(firstDay?.closeMinute ?? CLOSE_MINUTE),
      slotMinutes: firstDay ? firstDay.slots[0].endMinute - firstDay.slots[0].startMinute : SLOT_MINUTES,
      grid: schedule.map((day) => ({ date: day.date, slots: day.slots.map((slot) => ({
        ...slot, startTime: minuteToTime(slot.startMinute), endTime: minuteToTime(slot.endMinute),
        status: slot.status === 'pending' || slot.status === 'blocked' ? 'booked' : slot.status,
      })) })),
    };
  }
}
