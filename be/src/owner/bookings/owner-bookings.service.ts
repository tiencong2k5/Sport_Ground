import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AvailabilityService } from '../availability/availability.service';
import { OwnershipService } from '../common/ownership.service';
import { addDays, vnDateMinuteToInstant } from '../common/vn-time';
import { PricingService } from '../pricing/pricing.service';
import { OwnerBookingQueryDto } from './owner-booking.dto';

const bookingInclude = {
  user: { select: { id: true, name: true, email: true } },
  field: {
    select: {
      id: true,
      name: true,
      sportType: true,
      venue: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.BookingInclude;

@Injectable()
export class OwnerBookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
  ) {}

  async findMine(ownerId: string, query: OwnerBookingQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.BookingWhereInput = {
      field: {
        venue: { ownerId, ...(query.venueId ? { id: query.venueId } : {}) },
        ...(query.fieldId ? { id: query.fieldId } : {}),
      },
      ...(query.status ? { status: query.status } : {}),
      // Tab "Chờ duyệt" chỉ gồm đơn còn xử lý được (chưa qua giờ chơi), khớp với số trên trang tổng quan.
      // Đơn chờ đã quá giờ vẫn xem được ở tab "Tất cả".
      ...(query.status === BookingStatus.PENDING ? { endAt: { gt: new Date() } } : {}),
      ...(query.from || query.to
        ? {
            startAt: {
              ...(query.from ? { gte: vnDateMinuteToInstant(query.from, 0) } : {}),
              ...(query.to ? { lt: vnDateMinuteToInstant(addDays(query.to, 1), 0) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: bookingInclude,
        // Đơn chờ duyệt: gần nhất lên trước để xử lý kịp; còn lại: mới nhất lên trước.
        orderBy: { startAt: query.status === BookingStatus.PENDING ? 'asc' : 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async confirm(ownerId: string, bookingId: string) {
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    this.assertPending(booking.status);
    if (booking.endAt <= new Date()) {
      throw new BadRequestException('Đơn đã quá giờ chơi, không thể xác nhận');
    }

    // Chốt giá tại thời điểm xác nhận nếu lúc đặt chưa lưu.
    const totalPrice =
      booking.totalPrice ??
      (await this.pricing.quote(booking.fieldId, booking.startAt, booking.endAt)).totalPrice;

    const { count } = await this.prisma.booking.updateMany({
      where: { id: bookingId, status: BookingStatus.PENDING },
      data: { status: BookingStatus.CONFIRMED, decidedAt: new Date(), totalPrice },
    });
    if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
    return this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: bookingInclude,
    });
  }

  async reject(ownerId: string, bookingId: string, reason: string) {
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    this.assertPending(booking.status);

    const { count } = await this.prisma.booking.updateMany({
      where: { id: bookingId, status: BookingStatus.PENDING },
      data: { status: BookingStatus.REJECTED, rejectReason: reason, decidedAt: new Date() },
    });
    if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
    return this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: bookingInclude,
    });
  }

  /** Lịch của một sân theo ngày × khung giờ, kèm chi tiết các đơn trong khoảng. */
  async fieldSchedule(ownerId: string, fieldId: string, from: string, to: string) {
    const field = await this.ownership.getOwnedField(ownerId, fieldId);
    const days = await this.availability.getSchedule(fieldId, from, to, {
      includeBookingIds: true,
    });
    const bookings = await this.prisma.booking.findMany({
      where: {
        fieldId,
        startAt: { lt: vnDateMinuteToInstant(addDays(to, 1), 0) },
        endAt: { gt: vnDateMinuteToInstant(from, 0) },
      },
      include: { user: bookingInclude.user },
      orderBy: { startAt: 'asc' },
    });
    return {
      field: { id: field.id, name: field.name, sportType: field.sportType },
      venue: { id: field.venue.id, name: field.venue.name, slotMinutes: field.venue.slotMinutes },
      days,
      bookings,
    };
  }

  /** Lịch một ngày của tất cả sân con trong cụm (lưới sân × khung giờ). */
  async venueSchedule(ownerId: string, venueId: string, date: string) {
    const venue = await this.ownership.getOwnedVenue(ownerId, venueId);
    const fields = await this.prisma.sportField.findMany({
      where: { venueId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, sportType: true, isActive: true },
    });
    const schedules = await Promise.all(
      fields.map(async (field) => ({
        field,
        day: (await this.availability.getSchedule(field.id, date, date, { includeBookingIds: true }))[0],
      })),
    );
    return {
      venue: { id: venue.id, name: venue.name, slotMinutes: venue.slotMinutes },
      date,
      fields: schedules,
    };
  }

  private async getOwnedBooking(ownerId: string, bookingId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, field: { venue: { ownerId } } },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt sân');
    return booking;
  }

  private assertPending(status: BookingStatus) {
    if (status !== BookingStatus.PENDING) {
      throw new ConflictException(`Chỉ xử lý được đơn đang chờ duyệt (hiện tại: ${status})`);
    }
  }
}
