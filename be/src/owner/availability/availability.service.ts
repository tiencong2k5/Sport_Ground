import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, Prisma } from '../../generated/prisma/client';
import { occupyingBookingWhere } from '../../bookings/booking-occupancy';
import { PrismaService } from '../../prisma/prisma.service';
import { calculatePrice } from '../pricing/price-calculator';
import {
  addDays,
  dayOfWeekOf,
  formatMinute,
  isValidDateString,
  toVnParts,
  vnDateMinuteToInstant,
} from '../common/vn-time';

export type SlotStatus = 'available' | 'held' | 'pending' | 'booked' | 'blocked' | 'past';

export interface Slot {
  startAt: string;
  endAt: string;
  startMinute: number;
  endMinute: number;
  label: string;
  status: SlotStatus;
  price: number;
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

/**
 * Sinh khung giờ hoạt động từ giờ mở cửa + độ dài khung, và đánh dấu trạng thái
 * từng khung (trống / chờ duyệt / đã đặt / bảo trì / đã qua).
 *
 * Dùng chung: mục 2 dùng cho "theo dõi lịch đặt"; mục 1 có thể dùng `getSchedule`
 * để vẽ lưới lịch trống và `assertWithinOperatingHours` khi tạo đơn.
 */
@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  async getSchedule(
    fieldId: string,
    from: string,
    to: string,
    options: { includeBookingIds?: boolean } = {},
  ): Promise<DaySchedule[]> {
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

    const field = await this.prisma.sportField.findUnique({
      where: { id: fieldId },
      include: { venue: { include: { hours: true } }, priceRules: true },
    });
    if (!field?.venue) throw new NotFoundException('Không tìm thấy sân');

    const rangeStart = vnDateMinuteToInstant(from, 0);
    const rangeEnd = vnDateMinuteToInstant(addDays(to, 1), 0);
    const [bookings, blocks] = await Promise.all([
      this.prisma.booking.findMany({
        where: {
          fieldId,
          ...occupyingBookingWhere(),
          startAt: { lt: rangeEnd },
          endAt: { gt: rangeStart },
        },
        select: { id: true, startAt: true, endAt: true, status: true },
      }),
      this.prisma.fieldBlock.findMany({
        where: { fieldId, startAt: { lt: rangeEnd }, endAt: { gt: rangeStart } },
        select: { id: true, startAt: true, endAt: true, reason: true },
      }),
    ]);

    const now = new Date();
    const { slotMinutes } = field.venue;
    return dates.map((date) => {
      const dayOfWeek = dayOfWeekOf(date);
      const hours = field.venue!.hours.find((item) => item.dayOfWeek === dayOfWeek);
      if (!hours || hours.isClosed) {
        return { date, dayOfWeek, isClosed: true, openMinute: null, closeMinute: null, slots: [] };
      }

      const slots: Slot[] = [];
      for (
        let minute = hours.openMinute;
        minute + slotMinutes <= hours.closeMinute;
        minute += slotMinutes
      ) {
        const startAt = vnDateMinuteToInstant(date, minute);
        const endAt = vnDateMinuteToInstant(date, minute + slotMinutes);
        const block = blocks.find((item) => item.startAt < endAt && item.endAt > startAt);
        const booking = bookings.find((item) => item.startAt < endAt && item.endAt > startAt);

        let status: SlotStatus = 'available';
        if (block) status = 'blocked';
        else if (booking) {
          status = booking.status === BookingStatus.HOLD
            ? 'held'
            : booking.status === BookingStatus.CONFIRMED ? 'booked' : 'pending';
        }
        else if (startAt < now) status = 'past';

        slots.push({
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          startMinute: minute,
          endMinute: minute + slotMinutes,
          label: `${formatMinute(minute)}–${formatMinute(minute + slotMinutes)}`,
          status,
          price: calculatePrice(field.pricePerHour, field.priceRules, startAt, endAt).totalPrice,
          ...(options.includeBookingIds && booking && !block ? { bookingId: booking.id } : {}),
          ...(block ? { blockId: block.id, blockReason: block.reason } : {}),
        });
      }
      return {
        date,
        dayOfWeek,
        isClosed: false,
        openMinute: hours.openMinute,
        closeMinute: hours.closeMinute,
        slots,
      };
    });
  }

  /**
   * Kiểm tra một khoảng đặt có hợp lệ theo cấu hình của chủ sân:
   * trong giờ mở cửa, khớp ranh giới khung giờ, không trùng lịch bảo trì.
   * (Việc chống trùng với đơn khác vẫn do BookingsService của mục 1 xử lý.)
   * Có thể truyền transaction client để kiểm tra trong cùng transaction tạo đơn.
   */
  async assertBookable(fieldId: string, startAt: Date, endAt: Date, db: Db = this.prisma) {
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    if (startAt < new Date()) throw new BadRequestException('Không thể đặt khung giờ đã qua');

    const field = await db.sportField.findUnique({
      where: { id: fieldId },
      include: { venue: { include: { hours: true } } },
    });
    if (!field || !field.isActive) throw new NotFoundException('Không tìm thấy sân');
    if (!field.venue) return; // Sân cũ chưa gắn cụm sân: không có cấu hình giờ để kiểm tra.
    if (!field.venue.isActive) throw new BadRequestException('Cụm sân đang ngừng hoạt động');

    const start = toVnParts(startAt);
    const end = toVnParts(endAt);
    const endMinute = end.date === start.date ? end.minute : end.minute === 0 ? 24 * 60 : -1;
    if (endMinute < 0 || (end.date !== start.date && end.date !== addDays(start.date, 1))) {
      throw new BadRequestException('Một đơn đặt chỉ được nằm trong một ngày');
    }

    const hours = field.venue.hours.find((item) => item.dayOfWeek === start.dayOfWeek);
    if (!hours || hours.isClosed) throw new BadRequestException('Sân nghỉ vào ngày này');
    if (start.minute < hours.openMinute || endMinute > hours.closeMinute) {
      throw new BadRequestException(
        `Sân chỉ mở từ ${formatMinute(hours.openMinute)} đến ${formatMinute(hours.closeMinute)}`,
      );
    }
    const { slotMinutes } = field.venue;
    if (
      (start.minute - hours.openMinute) % slotMinutes !== 0 ||
      (endMinute - hours.openMinute) % slotMinutes !== 0
    ) {
      throw new BadRequestException(`Thời gian đặt phải theo khung ${slotMinutes} phút`);
    }

    const block = await db.fieldBlock.findFirst({
      where: { fieldId, startAt: { lt: endAt }, endAt: { gt: startAt } },
      select: { reason: true },
    });
    if (block) {
      throw new BadRequestException(
        `Sân đang bảo trì trong khung giờ này${block.reason ? `: ${block.reason}` : ''}`,
      );
    }
  }
}
