import { BadRequestException, ConflictException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus, HoldStatus, Prisma } from '../generated/prisma/client';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityService } from '../owner/availability/availability.service';
import { PricingService } from '../owner/pricing/pricing.service';
import { vnDateMinuteToInstant } from '../owner/common/vn-time';
import { validateSlotRange } from '../fields/schedule';
import { HOLD_MINUTES, isOverlapViolation } from './booking-occupancy';
import { checkCancellable } from './booking-policy';
import { canReview } from '../reviews/review-policy';
import { BookingContactDto } from './dto/booking-contact.dto';
import { BookingHistoryQueryDto } from './dto/booking-history-query.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { HoldBookingDto } from './dto/hold-booking.dto';

const bookingInclude = {
  field: { include: { complex: true, sportType: true } },
  review: { select: { rating: true } },
} satisfies Prisma.BookingInclude;
type BookingRecord = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
  ) {}

  async findMine(user: AuthenticatedUser, query: BookingHistoryQueryDto = {}) {
    const now = new Date();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Prisma.BookingWhereInput = {
      userId: user.userId,
      ...(query.status && { status: query.status }),
      ...(query.scope === 'upcoming' && { endAt: { gt: now } }),
      ...(query.scope === 'past' && { endAt: { lte: now } }),
    };
    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({ where, include: bookingInclude,
        orderBy: { startAt: query.scope === 'upcoming' ? 'asc' : 'desc' },
        skip: (page - 1) * limit, take: limit }),
      this.prisma.booking.count({ where }),
    ]);
    return { items: items.map((booking) => this.toPublicBooking(booking, now)), total, page, limit };
  }

  async hold(user: AuthenticatedUser, input: HoldBookingDto) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    this.assertBookableRange(startAt, endAt);
    const quote = await this.pricing.quote(input.fieldId, startAt, endAt);
    return this.reserve(input.fieldId, async (transaction) => {
      await transaction.bookingHold.updateMany({
        where: { userId: user.userId, status: HoldStatus.ACTIVE }, data: { status: HoldStatus.RELEASED },
      });
      await this.availability.assertBookable(input.fieldId, startAt, endAt, transaction);
      const hold = await transaction.bookingHold.create({ data: {
        id: randomUUID(), userId: user.userId, fieldId: input.fieldId, startAt, endAt,
        expiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
      } });
      return { ...hold, status: 'HOLD', holdExpiresAt: hold.expiresAt, totalPrice: quote.totalPrice };
    });
  }

  async confirmHold(user: AuthenticatedUser, holdId: string, input: BookingContactDto) {
    const hold = await this.prisma.bookingHold.findFirst({ where: { id: holdId, userId: user.userId } });
    if (!hold) throw new NotFoundException('Hold not found');
    return this.reserve(hold.fieldId, async (transaction) => {
      const { count } = await transaction.bookingHold.updateMany({
        where: { id: holdId, userId: user.userId, status: HoldStatus.ACTIVE, expiresAt: { gt: new Date() } },
        data: { status: HoldStatus.CONVERTED },
      });
      if (!count) throw new GoneException('The hold has expired or has already been submitted');
      this.assertBookableRange(hold.startAt, hold.endAt);
      await this.availability.assertBookable(hold.fieldId, hold.startAt, hold.endAt, transaction);
      const booking = await this.writeBooking(transaction, user, { ...input, fieldId: hold.fieldId,
        startAt: hold.startAt.toISOString(), endAt: hold.endAt.toISOString() });
      await transaction.bookingHold.update({ where: { id: holdId }, data: { bookingId: booking.id } });
      return booking;
    });
  }

  async releaseHold(user: AuthenticatedUser, holdId: string) {
    await this.prisma.bookingHold.updateMany({
      where: { id: holdId, userId: user.userId, status: HoldStatus.ACTIVE }, data: { status: HoldStatus.RELEASED },
    });
  }

  async cancel(user: AuthenticatedUser, bookingId: string, input: CancelBookingDto) {
    return this.prisma.$transaction(async (transaction) => {
      const booking = await transaction.booking.findFirst({ where: { id: bookingId, userId: user.userId } });
      if (!booking) throw new NotFoundException('Booking not found');
      const check = checkCancellable(booking);
      if (!check.allowed) throw new BadRequestException(check.reason);
      const { count } = await transaction.booking.updateMany({
        where: { id: booking.id, status: booking.status },
        data: { status: BookingStatus.CANCELLED, cancellationReason: input.reason || null,
          cancelledAt: new Date(), cancelledBy: user.userId },
      });
      if (!count) throw new ConflictException('The booking status has changed; please reload');
      await transaction.bookingStatusHistory.create({ data: {
        id: randomUUID(), bookingId, changedBy: user.userId, oldStatus: booking.status,
        newStatus: BookingStatus.CANCELLED, reason: input.reason || null,
      } });
      return this.toPublicBooking(await transaction.booking.findUniqueOrThrow({
        where: { id: bookingId }, include: bookingInclude,
      }));
    });
  }

  async create(user: AuthenticatedUser, input: CreateBookingDto) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    this.assertBookableRange(startAt, endAt);
    return this.reserve(input.fieldId, async (transaction) => {
      await this.availability.assertBookable(input.fieldId, startAt, endAt, transaction);
      return this.writeBooking(transaction, user, input);
    });
  }

  private async writeBooking(transaction: Prisma.TransactionClient, user: AuthenticatedUser, input: CreateBookingDto) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const quote = await this.pricing.quote(input.fieldId, startAt, endAt);
    const booking = await transaction.booking.create({
      data: {
        bookingCode: `SG-${randomUUID().toUpperCase()}`, userId: user.userId,
        fieldId: input.fieldId, startAt, endAt,
        totalDuration: (endAt.getTime() - startAt.getTime()) / 60_000,
        totalPrice: quote.totalPrice, contactName: input.contactName, contactPhone: input.contactPhone,
        customerNote: input.note || null,
        slots: { create: quote.segments.map((segment) => ({
          id: randomUUID(), startAt: vnDateMinuteToInstant(segment.date, segment.startMinute),
          endAt: vnDateMinuteToInstant(segment.date, segment.endMinute),
          unitPrice: segment.pricePerHour, subtotal: segment.amount,
        })) },
        statusHistory: { create: { id: randomUUID(), changedBy: user.userId,
          newStatus: BookingStatus.PENDING, reason: 'Booking created' } },
      }, include: bookingInclude,
    });
    return this.toPublicBooking(booking);
  }

  private toPublicBooking(booking: BookingRecord, now = new Date()) {
    const check = checkCancellable(booking, now);
    return { ...booking, totalPrice: Number(booking.totalPrice), note: booking.customerNote,
      cancelReason: booking.cancellationReason,
      field: { ...booking.field, sportType: booking.field.sportType.name,
        location: [booking.field.complex.address, booking.field.complex.district, booking.field.complex.province]
          .filter(Boolean).join(', ') },
      canCancel: check.allowed, canReview: canReview(booking, now), cancelBlockedReason: check.reason ?? null };
  }

  private async reserve<T>(fieldId: string, write: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${fieldId}))`;
        return write(transaction);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if ((error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') || isOverlapViolation(error)) {
        throw new ConflictException('The field was booked concurrently; please try another time');
      }
      throw error;
    }
  }

  private assertBookableRange(startAt: Date, endAt: Date) {
    const message = validateSlotRange(startAt, endAt);
    if (message) throw new BadRequestException(message);
    if (startAt <= new Date()) throw new BadRequestException('Cannot book a time slot in the past');
  }
}
