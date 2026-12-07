import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { BookingStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { validateSlotRange } from '../fields/schedule';
import {
  HOLD_MINUTES,
  isOverlapViolation,
  occupyingBookingWhere,
  overlapsWhere,
} from './booking-occupancy';
import { canReview } from '../reviews/review-policy';
import { checkCancellable } from './booking-policy';
import { BookingContactDto } from './dto/booking-contact.dto';
import { BookingHistoryQueryDto } from './dto/booking-history-query.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { HoldBookingDto } from './dto/hold-booking.dto';

type Transaction = Prisma.TransactionClient;

@Injectable()
export class BookingsService implements OnModuleInit, OnModuleDestroy {
  private cleanupTimer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    // Dọn các đơn giữ chỗ đã hết hạn mỗi phút (lịch trống vẫn đúng nhờ điều kiện holdExpiresAt)
    this.cleanupTimer = setInterval(() => {
      void this.deleteExpiredHolds().catch(() => undefined);
    }, 60_000);
    this.cleanupTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.cleanupTimer);
  }

  /** Lịch sử đặt sân của khách, lọc theo sắp tới / đã qua và trạng thái */
  async findMine(user: AuthenticatedUser, query: BookingHistoryQueryDto = {}) {
    const now = new Date();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const where: Prisma.BookingWhereInput = {
      userId: user.userId,
      status: query.status ?? { not: BookingStatus.HOLD },
      ...(query.scope === 'upcoming' && { endAt: { gt: now } }),
      ...(query.scope === 'past' && { endAt: { lte: now } }),
    };

    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: { field: true, review: { select: { rating: true } } },
        // Sắp tới: gần nhất lên đầu; còn lại: mới nhất lên đầu
        orderBy: { startAt: query.scope === 'upcoming' ? 'asc' : 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return {
      items: items.map((booking) => {
        const check = checkCancellable(booking, now);
        const hours =
          (booking.endAt.getTime() - booking.startAt.getTime()) / 3_600_000;
        return {
          ...booking,
          totalPrice: booking.totalPrice ?? Math.round(booking.field.pricePerHour * hours),
          canCancel: check.allowed,
          canReview: canReview(booking, now),
          cancelBlockedReason: check.reason ?? null,
        };
      }),
      total,
      page,
      limit,
    };
  }

  /** Giữ chỗ tạm HOLD_MINUTES phút cho các khung giờ liên tiếp đã chọn */
  async hold(user: AuthenticatedUser, input: HoldBookingDto) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    this.assertBookableRange(startAt, endAt);
    const fieldId = await this.getActiveFieldId(input.fieldId);

    // Mỗi người chỉ giữ một chỗ tại một thời điểm: chọn lại thì bỏ chỗ giữ cũ
    await this.prisma.booking.deleteMany({
      where: { userId: user.userId, status: BookingStatus.HOLD },
    });

    return this.reserve(fieldId, startAt, endAt, (transaction) =>
      transaction.booking.create({
        data: {
          userId: user.userId,
          fieldId,
          startAt,
          endAt,
          status: BookingStatus.HOLD,
          holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
        },
        include: { field: true },
      }),
    );
  }

  /** Hoàn tất form đặt sân cho chỗ đang giữ: HOLD -> PENDING (chờ chủ sân xác nhận) */
  async confirmHold(
    user: AuthenticatedUser,
    holdId: string,
    input: BookingContactDto,
  ) {
    const now = new Date();
    const { count } = await this.prisma.booking.updateMany({
      where: {
        id: holdId,
        userId: user.userId,
        status: BookingStatus.HOLD,
        holdExpiresAt: { gt: now },
      },
      data: {
        status: BookingStatus.PENDING,
        holdExpiresAt: null,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        note: input.note || null,
      },
    });
    if (count === 0) {
      const existing = await this.prisma.booking.findFirst({
        where: { id: holdId, userId: user.userId },
        select: { status: true },
      });
      if (!existing) throw new NotFoundException('Hold not found');
      if (existing.status !== BookingStatus.HOLD) {
        throw new ConflictException('This booking has already been submitted');
      }
      throw new GoneException(
        'The hold has expired; please select the time slots again',
      );
    }
    return this.prisma.booking.findUniqueOrThrow({
      where: { id: holdId },
      include: { field: true },
    });
  }

  /** Bỏ chỗ đang giữ (khách đóng form / chọn khung khác) */
  async releaseHold(user: AuthenticatedUser, holdId: string) {
    await this.prisma.booking.deleteMany({
      where: { id: holdId, userId: user.userId, status: BookingStatus.HOLD },
    });
  }

  /** Khách hủy đơn theo quy định trong booking-policy */
  async cancel(
    user: AuthenticatedUser,
    bookingId: string,
    input: CancelBookingDto,
  ) {
    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        userId: user.userId,
        status: { not: BookingStatus.HOLD },
      },
      select: { id: true, status: true, startAt: true },
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    const check = checkCancellable(booking);
    if (!check.allowed) {
      throw new BadRequestException(check.reason);
    }

    // Điều kiện status trong where tránh hủy đè khi chủ sân vừa đổi trạng thái
    const { count } = await this.prisma.booking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: {
        status: BookingStatus.CANCELLED,
        cancelReason: input.reason || null,
        cancelledAt: new Date(),
      },
    });
    if (count === 0) {
      throw new ConflictException(
        'The booking status has changed; please reload',
      );
    }
    return this.prisma.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: { field: true },
    });
  }

  deleteExpiredHolds(now = new Date()) {
    return this.prisma.booking.deleteMany({
      where: { status: BookingStatus.HOLD, holdExpiresAt: { lte: now } },
    });
  }

  async create(user: AuthenticatedUser, input: CreateBookingDto) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    this.assertBookableRange(startAt, endAt);
    const fieldId = await this.getActiveFieldId(input.fieldId);

    return this.reserve(fieldId, startAt, endAt, (transaction) =>
      transaction.booking.create({
        data: {
          userId: user.userId,
          fieldId,
          startAt,
          endAt,
          contactName: input.contactName,
          contactPhone: input.contactPhone,
          note: input.note || null,
        },
        include: { field: true },
      }),
    );
  }

  private async getActiveFieldId(fieldId: string) {
    const field = await this.prisma.sportField.findFirst({
      where: { id: fieldId, isActive: true },
      select: { id: true },
    });
    if (!field) {
      throw new NotFoundException('Field not found');
    }
    return field.id;
  }

  /**
   * Chống đặt trùng 2 lớp:
   * 1. Trong transaction Serializable kiểm tra trước có đơn giao khung giờ không (báo lỗi rõ ràng).
   * 2. Exclusion constraint "Booking_no_overlap" ở database chặn tuyệt đối khi có request đồng thời.
   */
  private async reserve<T>(
    fieldId: string,
    startAt: Date,
    endAt: Date,
    write: (transaction: Transaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          // Đơn HOLD hết hạn vẫn nằm trong exclusion constraint nên xóa trước khi đặt đè lên
          await transaction.booking.deleteMany({
            where: {
              fieldId,
              status: BookingStatus.HOLD,
              holdExpiresAt: { lte: new Date() },
              ...overlapsWhere(startAt, endAt),
            },
          });
          const overlapping = await transaction.booking.findFirst({
            where: {
              fieldId,
              ...occupyingBookingWhere(),
              ...overlapsWhere(startAt, endAt),
            },
            select: { id: true },
          });
          if (overlapping) {
            throw new ConflictException(
              'The field is already booked for this time',
            );
          }
          return write(transaction);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034') ||
        isOverlapViolation(error)
      ) {
        throw new ConflictException(
          'The field was booked concurrently; please try another time',
        );
      }
      throw error;
    }
  }

  private assertBookableRange(startAt: Date, endAt: Date, now = new Date()) {
    const message = validateSlotRange(startAt, endAt);
    if (message) {
      throw new BadRequestException(message);
    }
    if (startAt <= now) {
      throw new BadRequestException('Cannot book a time slot in the past');
    }
  }
}
