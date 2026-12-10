import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus, HoldStatus, Prisma } from '../generated/prisma/client';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { AvailabilityService } from '../owner/availability/availability.service';
import { vnDateMinuteToInstant } from '../owner/common/vn-time';
import { PricingService } from '../owner/pricing/pricing.service';
import { EmailNotificationService } from '../notifications/email-notification.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  canCancelBooking,
  canReviewBooking,
  CONFIRMED_CANCELLATION_NOTICE_MS,
  isValidBookingSlotCount,
  canTransitionBooking,
  isBookingLifecycleStatus,
} from './booking-policy';
import { BookingHistoryQueryDto } from './dto/booking-history-query.dto';
import { BookingNoteDto } from './dto/booking-note.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { HoldBookingDto } from './dto/hold-booking.dto';

const publicFieldInclude = {
  complex: true,
  sportType: true,
  pricingRules: {
    where: { status: 'ACTIVE' },
    select: { pricePerHour: true },
  },
} satisfies Prisma.SportFieldInclude;

const bookingInclude = {
  field: { include: publicFieldInclude },
  review: { select: { rating: true } },
  user: { select: { name: true, phone: true, email: true } },
} satisfies Prisma.BookingInclude;

type BookingRecord = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;
type PublicFieldRecord = Prisma.SportFieldGetPayload<{
  include: typeof publicFieldInclude;
}>;

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
    private readonly email: EmailNotificationService,
  ) {}

  async findMine(user: AuthenticatedUser, query: BookingHistoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const now = new Date();
    const where: Prisma.BookingWhereInput = {
      userId: user.userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.scope === 'upcoming'
        ? { startAt: { gte: now } }
        : query.scope === 'past'
          ? { startAt: { lt: now } }
          : {}),
    };
    const [bookings, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        include: bookingInclude,
        orderBy: { startAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      items: bookings.map((booking) => this.toHistoryItem(booking, now)),
      total,
      page,
      limit,
    };
  }

  async create(user: AuthenticatedUser, input: CreateBookingDto) {
    const { startAt, endAt } = this.parseRange(input.startAt, input.endAt);
    const quote = await this.pricing.quote(input.fieldId, startAt, endAt);
    const booking = await this.runSerializable((transaction) =>
      this.createBookingInTransaction(
        transaction,
        user,
        input.fieldId,
        startAt,
        endAt,
        quote,
        input.note,
        input,
      ),
    );
    void this.email.send(
      booking.customerEmail ?? user.email,
      `Đã nhận yêu cầu đặt sân ${booking.bookingCode}`,
      this.bookingEmailText('Yêu cầu đặt sân đã được ghi nhận và đang chờ chủ sân xác nhận.', booking),
    );
    return this.toBookingView(booking);
  }

  async hold(user: AuthenticatedUser, input: HoldBookingDto) {
    const { startAt, endAt } = this.parseRange(input.startAt, input.endAt);
    const quote = await this.pricing.quote(input.fieldId, startAt, endAt);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const hold = await this.runSerializable(async (transaction) => {
      await transaction.bookingHold.updateMany({
        where: {
          userId: user.userId,
          status: HoldStatus.ACTIVE,
          expiresAt: { gt: now },
        },
        data: { status: HoldStatus.RELEASED },
      });
      await this.assertBookableRange(
        transaction,
        input.fieldId,
        startAt,
        endAt,
      );
      const field = await transaction.sportField.findFirst({
        where: {
          id: input.fieldId,
          isActive: true,
          complex: { status: 'ACTIVE' },
        },
        include: publicFieldInclude,
      });
      if (!field) throw new NotFoundException('Không tìm thấy sân');
      return transaction.bookingHold.create({
        data: {
          id: randomUUID(),
          userId: user.userId,
          fieldId: input.fieldId,
          startAt,
          endAt,
          expiresAt,
          status: HoldStatus.ACTIVE,
        },
      }).then((record) => ({ record, field }));
    });

    return this.toHoldView(hold.record, hold.field, quote.totalPrice);
  }

  async confirmHold(
    user: AuthenticatedUser,
    holdId: string,
    input: BookingNoteDto,
  ) {
    const hold = await this.prisma.bookingHold.findFirst({
      where: { id: holdId, userId: user.userId },
    });
    if (!hold) throw new NotFoundException('Không tìm thấy lượt giữ chỗ');
    if (hold.status !== HoldStatus.ACTIVE || hold.expiresAt <= new Date()) {
      throw new ConflictException('Lượt giữ chỗ đã hết hạn hoặc không còn hiệu lực');
    }

    const quote = await this.pricing.quote(hold.fieldId, hold.startAt, hold.endAt);
    const booking = await this.runSerializable(async (transaction) => {
      const { count } = await transaction.bookingHold.updateMany({
        where: {
          id: holdId,
          userId: user.userId,
          status: HoldStatus.ACTIVE,
          expiresAt: { gt: new Date() },
        },
        data: { status: HoldStatus.RELEASED },
      });
      if (count !== 1) {
        throw new ConflictException('Lượt giữ chỗ đã hết hạn hoặc không còn hiệu lực');
      }

      const created = await this.createBookingInTransaction(
        transaction,
        user,
        hold.fieldId,
        hold.startAt,
        hold.endAt,
        quote,
        input.note,
        input,
      );
      await transaction.bookingHold.update({
        where: { id: holdId },
        data: { status: HoldStatus.CONVERTED, bookingId: created.id },
      });
      return created;
    });
    void this.email.send(
      booking.customerEmail ?? user.email,
      `Đã nhận yêu cầu đặt sân ${booking.bookingCode}`,
      this.bookingEmailText('Yêu cầu đặt sân đã được ghi nhận và đang chờ chủ sân xác nhận.', booking),
    );
    return this.toBookingView(booking);
  }

  async releaseHold(user: AuthenticatedUser, holdId: string) {
    await this.prisma.bookingHold.updateMany({
      where: {
        id: holdId,
        userId: user.userId,
        status: HoldStatus.ACTIVE,
      },
      data: { status: HoldStatus.RELEASED },
    });
  }

  async cancel(
    user: AuthenticatedUser,
    bookingId: string,
    input: CancelBookingDto,
  ) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId: user.userId },
      include: { field: { select: { complex: { select: { ownerId: true } } } } },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt sân');
    const now = new Date();
    if (!canCancelBooking(booking.status, booking.startAt, now)) {
      throw new ConflictException('Đơn đặt sân không còn trong thời hạn được hủy');
    }
    if (!isBookingLifecycleStatus(booking.status) || !canTransitionBooking(booking.status, BookingStatus.CANCELLED)) {
      throw new ConflictException(`Không thể chuyển đơn từ ${booking.status} sang ${BookingStatus.CANCELLED}`);
    }

    await this.runSerializable(async (transaction) => {
      const { count } = await transaction.booking.updateMany({
        where: {
          id: bookingId,
          userId: user.userId,
          status: booking.status,
        },
        data: {
          status: BookingStatus.CANCELLED,
          cancellationReason: input.reason ?? null,
          cancelledBy: user.userId,
          cancelledAt: now,
        },
      });
      if (count !== 1) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
      await transaction.bookingStatusHistory.create({
        data: {
          id: randomUUID(),
          bookingId,
          changedBy: user.userId,
          oldStatus: booking.status,
          newStatus: BookingStatus.CANCELLED,
          reason: input.reason ?? null,
        },
      });
      await transaction.notification.create({
        data: {
          id: randomUUID(),
          userId: booking.field.complex.ownerId,
          title: 'Khách đã hủy đơn đặt sân',
          content: `Khách hàng đã hủy đơn ${booking.bookingCode}.`,
          type: 'BOOKING_CANCELLED',
          referenceId: booking.id,
          referenceType: 'BOOKING',
        },
      });
    });

    const updated = await this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: bookingInclude,
    });
    void this.email.send(
      user.email,
      `Đã hủy đơn đặt sân ${updated.bookingCode}`,
      this.bookingEmailText('Đơn đặt sân của bạn đã được hủy.', updated),
    );
    return this.toBookingView(updated);
  }

  private bookingEmailText(
    message: string,
    booking: Pick<BookingRecord, 'bookingCode' | 'startAt' | 'endAt' | 'field'>,
  ) {
    const format = (date: Date) =>
      date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    return [
      message,
      `Mã đơn: ${booking.bookingCode}`,
      `Sân: ${booking.field.name}`,
      `Bắt đầu: ${format(booking.startAt)}`,
      `Kết thúc: ${format(booking.endAt)}`,
    ].join('\n');
  }

  private async createBookingInTransaction(
    transaction: Prisma.TransactionClient,
    user: AuthenticatedUser,
    fieldId: string,
    startAt: Date,
    endAt: Date,
    quote: Awaited<ReturnType<PricingService['quote']>>,
    note?: string,
    contact?: Pick<BookingNoteDto, 'customerName' | 'customerPhone' | 'customerEmail'>,
  ) {
    await this.assertBookableRange(transaction, fieldId, startAt, endAt);
    const totalDuration = (endAt.getTime() - startAt.getTime()) / 60_000;
    const booking = await transaction.booking.create({
      data: {
        bookingCode: `SG-${randomUUID().toUpperCase()}`,
        userId: user.userId,
        fieldId,
        startAt,
        endAt,
        totalDuration,
        totalPrice: new Prisma.Decimal(quote.totalPrice.toFixed(2)),
        status: BookingStatus.PENDING,
        customerNote: note ?? null,
        customerName: contact?.customerName ?? user.name,
        customerPhone: contact?.customerPhone ?? user.phone,
        customerEmail: contact?.customerEmail ?? user.email,
        slots: {
          create: quote.segments.map((segment) => ({
            id: randomUUID(),
            startAt: this.instantForVnMinute(segment.date, segment.startMinute),
            endAt: this.instantForVnMinute(segment.date, segment.endMinute),
            unitPrice: new Prisma.Decimal(segment.pricePerHour.toFixed(2)),
            subtotal: new Prisma.Decimal(segment.amount.toFixed(2)),
          })),
        },
        statusHistory: {
          create: {
            id: randomUUID(),
            oldStatus: null,
            newStatus: BookingStatus.PENDING,
            changedBy: user.userId,
            reason: 'Booking created',
          },
        },
      },
      include: bookingInclude,
    });
    await transaction.notification.createMany({
      data: [
        {
          id: randomUUID(),
          userId: user.userId,
          title: 'Đặt sân thành công',
          content: `Đơn ${booking.bookingCode} đang chờ chủ sân xác nhận.`,
          type: 'BOOKING_CREATED',
          referenceId: booking.id,
          referenceType: 'BOOKING',
        },
        {
          id: randomUUID(),
          userId: booking.field.complex.ownerId,
          title: 'Có đơn đặt sân mới',
          content: `Bạn có yêu cầu đặt sân ${booking.field.name} cần xử lý.`,
          type: 'BOOKING_NEW',
          referenceId: booking.id,
          referenceType: 'BOOKING',
        },
      ],
    });
    return booking;
  }

  private async assertBookableRange(
    transaction: Prisma.TransactionClient,
    fieldId: string,
    startAt: Date,
    endAt: Date,
  ) {
    const { slotDuration } = await this.availability.assertBookable(
      fieldId,
      startAt,
      endAt,
      transaction,
    );
    const slotCount =
      (endAt.getTime() - startAt.getTime()) / (slotDuration * 60_000);
    if (!isValidBookingSlotCount(slotCount)) {
      throw new BadRequestException('Mỗi lần đặt tối đa 4 khung giờ liên tiếp');
    }
  }

  private parseRange(startValue: string, endValue: string) {
    const startAt = new Date(startValue);
    const endAt = new Date(endValue);
    if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime())) {
      throw new BadRequestException('Thời gian đặt không hợp lệ');
    }
    if (endAt <= startAt) {
      throw new BadRequestException('endAt phải sau startAt');
    }
    const duration = (endAt.getTime() - startAt.getTime()) / 60_000;
    if (!Number.isInteger(duration)) {
      throw new BadRequestException('Thời lượng đặt phải là số phút nguyên');
    }
    return { startAt, endAt };
  }

  private async runSerializable<T>(
    work: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (isBookingConflict(error)) {
        throw new ConflictException(
          'Khung giờ vừa được người khác đặt hoặc giữ; vui lòng chọn giờ khác',
        );
      }
      throw error;
    }
  }

  private toHistoryItem(booking: BookingRecord, now: Date) {
    const canCancel = canCancelBooking(booking.status, booking.startAt, now);
    const canReview =
      !booking.review && canReviewBooking(booking.status, booking.endAt, now);
    let cancelBlockedReason: string | null = null;
    if (
      booking.status === BookingStatus.CONFIRMED &&
      booking.startAt.getTime() - now.getTime() <
        CONFIRMED_CANCELLATION_NOTICE_MS
    ) {
      cancelBlockedReason = 'Đơn đã xác nhận chỉ hủy trước giờ chơi ít nhất 2 giờ';
    } else if (
      booking.status === BookingStatus.PENDING &&
      booking.startAt <= now
    ) {
      cancelBlockedReason = 'Giờ chơi đã bắt đầu';
    }

    return {
      ...this.toBookingView(booking),
      canCancel,
      cancelBlockedReason,
      canReview,
      review: booking.review,
    };
  }

  private toBookingView(booking: BookingRecord) {
    return {
      ...booking,
      totalPrice: Number(booking.totalPrice),
      note: booking.customerNote,
      customerName: booking.customerName ?? booking.user.name,
      customerPhone: booking.customerPhone ?? booking.user.phone,
      customerEmail: booking.customerEmail ?? booking.user.email,
      cancelReason: booking.cancellationReason,
      cancelledAt: booking.cancelledAt?.toISOString() ?? null,
      holdExpiresAt: null,
      field: this.toPublicField(booking.field),
    };
  }

  private toHoldView(
    hold: {
      id: string;
      startAt: Date;
      endAt: Date;
      expiresAt: Date;
      createdAt: Date;
    },
    field: PublicFieldRecord,
    totalPrice: number,
  ) {
    return {
      id: hold.id,
      status: 'HOLD' as const,
      startAt: hold.startAt.toISOString(),
      endAt: hold.endAt.toISOString(),
      holdExpiresAt: hold.expiresAt.toISOString(),
      createdAt: hold.createdAt.toISOString(),
      totalPrice,
      field: this.toPublicField(field),
    };
  }

  private toPublicField(field: PublicFieldRecord) {
    const prices = field.pricingRules.map((rule) => Number(rule.pricePerHour));
    return {
      id: field.id,
      name: field.name,
      sportType: field.sportType.name,
      location: [field.complex.address, field.complex.district, field.complex.province]
        .filter(Boolean)
        .join(', '),
      description: field.description,
      pricePerHour: prices.length ? Math.min(...prices) : null,
      isActive: field.isActive,
    };
  }

  private instantForVnMinute(date: string, minute: number) {
    return vnDateMinuteToInstant(date, minute);
  }
}

function isBookingConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === 'P2034') return true;
  if (error.code !== 'P2004') return false;
  const databaseError = error.meta?.database_error;
  return typeof databaseError === 'string' &&
    (databaseError.includes('Booking_no_overlap') || databaseError.includes('23P01'));
}
