import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { canReviewBooking } from '../bookings/booking-policy';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewListQueryDto } from './dto/review-list-query.dto';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForField(fieldId: string, query: ReviewListQueryDto) {
    const field = await this.prisma.sportField.findFirst({
      where: { id: fieldId, isActive: true, complex: { status: 'ACTIVE' } },
      select: { complexId: true },
    });
    if (!field) throw new NotFoundException('Field not found');

    const where: Prisma.ReviewWhereInput = {
      complexId: field.complexId,
      status: 'VISIBLE',
    };
    const page = query.page ?? 1;
    const limit = query.limit ?? 5;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.review.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async create(user: AuthenticatedUser, input: CreateReviewDto) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: input.bookingId, userId: user.userId },
      include: { field: { select: { complexId: true } }, review: true },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt sân');
    if (
      !canReviewBooking(
        booking.status,
        booking.endAt,
        new Date(),
      )
    ) {
      throw new ConflictException('Chỉ đánh giá được sau khi đã kết thúc giờ chơi');
    }
    if (booking.review) {
      throw new ConflictException('Đơn đặt sân này đã được đánh giá');
    }

    const now = new Date();
    try {
      return await this.prisma.review.create({
        data: {
          id: randomUUID(),
          bookingId: booking.id,
          userId: user.userId,
          complexId: booking.field.complexId,
          rating: input.rating,
          comment: input.comment ?? null,
          status: 'VISIBLE',
          createdAt: now,
          updatedAt: now,
        },
        include: { user: { select: { name: true } } },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Đơn đặt sân này đã được đánh giá');
      }
      throw error;
    }
  }
}
