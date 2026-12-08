import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus, Prisma } from '../generated/prisma/client';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { AvailabilityService } from '../owner/availability/availability.service';
import { PricingService } from '../owner/pricing/pricing.service';
import { vnDateMinuteToInstant } from '../owner/common/vn-time';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
  ) {}

  findMine(user: AuthenticatedUser) {
    return this.prisma.booking.findMany({
      where: { userId: user.userId },
      include: {
        field: { include: { complex: true, sportType: true } },
        slots: { orderBy: { startAt: 'asc' } },
        statusHistory: { orderBy: { changedAt: 'asc' } },
      },
      orderBy: { startAt: 'desc' },
    });
  }

  async create(user: AuthenticatedUser, input: CreateBookingDto) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (endAt <= startAt) {
      throw new ConflictException('endAt must be later than startAt');
    }

    const field = await this.prisma.sportField.findFirst({
      where: { id: input.fieldId, isActive: true, complex: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!field) throw new NotFoundException('Field not found');
    const quote = await this.pricing.quote(field.id, startAt, endAt);
    const totalDuration = (endAt.getTime() - startAt.getTime()) / 60_000;
    if (!Number.isInteger(totalDuration)) {
      throw new ConflictException('Booking duration must be a whole number of minutes');
    }

    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          await this.availability.assertBookable(field.id, startAt, endAt, transaction);
          const booking = await transaction.booking.create({
            data: {
              bookingCode: `SG-${randomUUID().toUpperCase()}`,
              userId: user.userId,
              fieldId: field.id,
              startAt,
              endAt,
              totalDuration,
              totalPrice: new Prisma.Decimal(quote.totalPrice.toFixed(2)),
              status: BookingStatus.PENDING,
              slots: {
                create: quote.segments.map((segment) => ({
                  id: randomUUID(),
                  startAt: vnDateMinuteToInstant(segment.date, segment.startMinute),
                  endAt: vnDateMinuteToInstant(segment.date, segment.endMinute),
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
            include: {
              field: { include: { complex: true, sportType: true } },
              slots: { orderBy: { startAt: 'asc' } },
            },
          });
          return booking;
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
}
