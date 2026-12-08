import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewListQueryDto } from './dto/review-list-query.dto';
import { canReview } from './review-policy';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthenticatedUser, input: CreateReviewDto) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: input.bookingId, userId: user.userId },
      select: {
        id: true,
        fieldId: true,
        field: { select: { complexId: true } },
        status: true,
        endAt: true,
        review: { select: { id: true } },
      },
    });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    if (booking.review) {
      throw new ConflictException('This booking has already been reviewed');
    }
    if (!canReview(booking)) {
      throw new BadRequestException(
        'Only confirmed bookings that have finished can be reviewed',
      );
    }

    try {
      return await this.prisma.review.create({
        data: {
          id: randomUUID(),
          updatedAt: new Date(),
          bookingId: booking.id,
          complexId: booking.field.complexId,
          userId: user.userId,
          rating: input.rating,
          comment: input.comment || null,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('This booking has already been reviewed');
      }
      throw error;
    }
  }

  async listForField(fieldId: string, query: ReviewListQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const [items, total] = await Promise.all([
      this.prisma.review.findMany({
        where: { status: 'VISIBLE', booking: { fieldId } },
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          user: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where: { status: 'VISIBLE', booking: { fieldId } } }),
    ]);
    return { items, total, page, limit };
  }

  async summaryForField(fieldId: string) {
    const result = await this.prisma.review.aggregate({
      where: { status: 'VISIBLE', booking: { fieldId } },
      _avg: { rating: true },
      _count: { _all: true },
    });
    return {
      average: result._avg.rating
        ? Math.round(result._avg.rating * 10) / 10
        : null,
      count: result._count._all,
    };
  }
}
