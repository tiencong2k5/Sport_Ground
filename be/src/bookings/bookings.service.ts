import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { validateSlotRange } from '../fields/schedule';
import { CreateBookingDto } from './dto/create-booking.dto';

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

    const field = await this.prisma.sportField.findFirst({
      where: { id: input.fieldId, isActive: true },
      select: { id: true },
    });
    if (!field) {
      throw new NotFoundException('Field not found');
    }

    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const overlappingBooking = await transaction.booking.findFirst({
            where: {
              fieldId: field.id,
              status: { not: BookingStatus.CANCELLED },
              startAt: { lt: endAt },
              endAt: { gt: startAt },
            },
            select: { id: true },
          });
          if (overlappingBooking) {
            throw new ConflictException(
              'The field is already booked for this time',
            );
          }

          return transaction.booking.create({
            data: {
              userId: user.userId,
              fieldId: field.id,
              startAt,
              endAt,
              contactName: input.contactName,
              contactPhone: input.contactPhone,
              note: input.note || null,
            },
            include: { field: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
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
