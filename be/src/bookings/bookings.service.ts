import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { validateSlotRange } from '../fields/schedule';
import {
  isOverlapViolation,
  occupyingBookingWhere,
  overlapsWhere,
} from './booking-occupancy';
import { CreateBookingDto } from './dto/create-booking.dto';

type Transaction = Prisma.TransactionClient;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  findMine(user: AuthenticatedUser) {
    return this.prisma.booking.findMany({
      where: { userId: user.userId },
      include: { field: true },
      orderBy: { startAt: 'desc' },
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
