import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailNotificationService } from '../../notifications/email-notification.service';
import { AvailabilityService } from '../availability/availability.service';
import { OwnershipService } from '../common/ownership.service';
import { addDays, vnDateMinuteToInstant } from '../common/vn-time';
import { OwnerBookingQueryDto } from './owner-booking.dto';
import { canTransitionBooking, isBookingLifecycleStatus } from '../../bookings/booking-policy';

const bookingInclude = {
  user: { select: { id: true, name: true, email: true, phone: true } },
  field: {
    include: {
      sportType: true,
      complex: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.BookingInclude;
type OwnerBookingRecord = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

@Injectable()
export class OwnerBookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
    private readonly availability: AvailabilityService,
    private readonly email: EmailNotificationService,
  ) {}

  async findMine(ownerId: string, query: OwnerBookingQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.BookingWhereInput = {
      field: {
        complex: { ownerId, ...(query.venueId ? { id: query.venueId } : {}) },
        ...(query.fieldId ? { id: query.fieldId } : {}),
      },
      ...(query.status ? { status: query.status } : {}),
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

    const [records, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: bookingInclude,
        orderBy: { startAt: query.status === BookingStatus.PENDING ? 'asc' : 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { items: records.map((booking) => this.toOwnerBooking(booking)), total, page, pageSize };
  }

  async confirm(ownerId: string, bookingId: string) {
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    this.assertPending(booking.status);
    this.assertTransition(booking.status, BookingStatus.CONFIRMED);
    if (booking.endAt <= new Date()) {
      throw new BadRequestException('Đơn đã quá giờ chơi, không thể xác nhận');
    }

    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.booking.updateMany({
        where: { id: bookingId, status: BookingStatus.PENDING },
        data: {
          status: BookingStatus.CONFIRMED,
          confirmedBy: ownerId,
          confirmedAt: new Date(),
        },
      });
      if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
      await transaction.bookingStatusHistory.create({
        data: {
          id: randomUUID(),
          bookingId,
          changedBy: ownerId,
          oldStatus: BookingStatus.PENDING,
          newStatus: BookingStatus.CONFIRMED,
        },
      });
      await transaction.notification.create({
        data: {
          id: randomUUID(),
          userId: booking.userId,
          title: 'Đơn đặt sân đã được xác nhận',
          content: `Chủ sân đã xác nhận đơn ${booking.bookingCode}.`,
          type: 'BOOKING_CONFIRMED',
          referenceId: booking.id,
          referenceType: 'BOOKING',
        },
      });
    });
    const confirmed = await this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: bookingInclude,
    });
    void this.email.send(
      confirmed.user.email,
      `Đơn đặt sân ${confirmed.bookingCode} đã được xác nhận`,
      `Chủ sân đã xác nhận đơn ${confirmed.bookingCode}.\nSân: ${confirmed.field.name}\nBắt đầu: ${confirmed.startAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}\nKết thúc: ${confirmed.endAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`,
    );
    return this.toOwnerBooking(confirmed);
  }

  async reject(ownerId: string, bookingId: string, reason: string) {
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    this.assertPending(booking.status);
    this.assertTransition(booking.status, BookingStatus.REJECTED);

    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.booking.updateMany({
        where: { id: bookingId, status: BookingStatus.PENDING },
        data: {
          status: BookingStatus.REJECTED,
          cancellationReason: reason,
        },
      });
      if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
      await transaction.bookingStatusHistory.create({
        data: {
          id: randomUUID(),
          bookingId,
          changedBy: ownerId,
          oldStatus: BookingStatus.PENDING,
          newStatus: BookingStatus.REJECTED,
          reason,
        },
      });
      await transaction.notification.create({
        data: {
          id: randomUUID(),
          userId: booking.userId,
          title: 'Đơn đặt sân bị từ chối',
          content: `Đơn ${booking.bookingCode} bị từ chối. Lý do: ${reason}`,
          type: 'BOOKING_REJECTED',
          referenceId: booking.id,
          referenceType: 'BOOKING',
        },
      });
    });
    const rejected = await this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: bookingInclude,
    });
    void this.email.send(
      rejected.user.email,
      `Đơn đặt sân ${rejected.bookingCode} đã bị từ chối`,
      `Chủ sân đã từ chối đơn ${rejected.bookingCode}.\nSân: ${rejected.field.name}\nLý do: ${reason}`,
    );
    return this.toOwnerBooking(rejected);
  }

  async complete(ownerId: string, bookingId: string) {
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new ConflictException('Chỉ hoàn thành được đơn đã xác nhận');
    }
    this.assertTransition(booking.status, BookingStatus.COMPLETED);
    const now = new Date();
    if (booking.endAt > now) {
      throw new BadRequestException('Chỉ hoàn thành đơn sau khi đã hết giờ chơi');
    }

    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.booking.updateMany({
        where: { id: bookingId, status: BookingStatus.CONFIRMED },
        data: { status: BookingStatus.COMPLETED, completedAt: now },
      });
      if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
      await transaction.bookingStatusHistory.create({
        data: {
          id: randomUUID(),
          bookingId,
          changedBy: ownerId,
          oldStatus: BookingStatus.CONFIRMED,
          newStatus: BookingStatus.COMPLETED,
          reason: 'Booking completed',
        },
      });
    });
    const completed = await this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: bookingInclude,
    });
    return this.toOwnerBooking(completed);
  }

  async fieldSchedule(ownerId: string, fieldId: string, from: string, to: string) {
    const field = await this.ownership.getOwnedField(ownerId, fieldId);
    const [sportType, operatingHour, days, bookingRecords] = await Promise.all([
      this.prisma.sportType.findUniqueOrThrow({ where: { id: field.sportTypeId } }),
      this.prisma.operatingHour.findFirst({
        where: { fieldId },
        orderBy: { dayOfWeek: 'asc' },
        select: { slotDuration: true },
      }),
      this.availability.getSchedule(fieldId, from, to, { includeBookingIds: true }),
      this.prisma.booking.findMany({
        where: {
          fieldId,
          startAt: { lt: vnDateMinuteToInstant(addDays(to, 1), 0) },
          endAt: { gt: vnDateMinuteToInstant(from, 0) },
        },
        include: { user: bookingInclude.user },
        orderBy: { startAt: 'asc' },
      }),
    ]);
    const bookings = bookingRecords.map((booking) => ({
      ...booking,
      totalPrice: Number(booking.totalPrice),
      rejectReason: booking.cancellationReason,
    }));
    return {
      field: { id: field.id, name: field.name, sportType: sportType.name },
      venue: {
        id: field.venue.id,
        name: field.venue.name,
        slotMinutes: operatingHour?.slotDuration ?? 60,
      },
      days,
      bookings,
    };
  }

  async venueSchedule(ownerId: string, venueId: string, date: string) {
    const venue = await this.ownership.getOwnedVenue(ownerId, venueId);
    const fields = await this.prisma.sportField.findMany({
      where: { complexId: venueId },
      include: { sportType: true, operatingHours: { take: 1, orderBy: { dayOfWeek: 'asc' } } },
      orderBy: { name: 'asc' },
    });
    const schedulesByField = await this.availability.getSchedules(
      fields.map((field) => field.id),
      date,
      date,
      { includeBookingIds: true },
    );
    const schedules = fields.map((field) => ({
        field: {
          id: field.id,
          name: field.name,
          sportType: field.sportType.name,
          isActive: field.isActive,
        },
        day: schedulesByField.get(field.id)?.[0],
      }));
    return {
      venue: {
        id: venue.id,
        name: venue.name,
        slotMinutes: fields[0]?.operatingHours[0]?.slotDuration ?? 60,
      },
      date,
      fields: schedules,
    };
  }

  private async getOwnedBooking(ownerId: string, bookingId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, field: { complex: { ownerId } } },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt sân');
    return booking;
  }

  private assertPending(status: BookingStatus) {
    if (status !== BookingStatus.PENDING) {
      throw new ConflictException(`Chỉ xử lý được đơn đang chờ duyệt (hiện tại: ${status})`);
    }
  }

  private assertTransition(current: BookingStatus, next: BookingStatus) {
    if (!isBookingLifecycleStatus(current) || !isBookingLifecycleStatus(next) || !canTransitionBooking(current, next)) {
      throw new ConflictException(`Không thể chuyển đơn từ ${current} sang ${next}`);
    }
  }

  private toOwnerBooking(booking: OwnerBookingRecord) {
    return {
      ...booking,
      totalPrice: Number(booking.totalPrice),
      rejectReason: booking.cancellationReason,
      field: {
        ...booking.field,
        sportType: booking.field.sportType.name,
        venue: booking.field.complex,
      },
    };
  }
}
