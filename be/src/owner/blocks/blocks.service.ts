import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ACTIVE_BOOKING_STATUSES } from '../availability/availability.service';
import { OwnershipService } from '../common/ownership.service';
import { DateRangeQueryDto } from '../common/query-date.dto';
import { addDays, vnDateMinuteToInstant } from '../common/vn-time';
import { CreateFieldBlockDto } from './field-block.dto';

const MAX_BLOCK_DAYS = 90;

@Injectable()
export class BlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
  ) {}

  async findByField(ownerId: string, fieldId: string, query: DateRangeQueryDto) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    return this.prisma.fieldBlock.findMany({
      where: {
        fieldId,
        ...(query.to ? { startAt: { lt: vnDateMinuteToInstant(addDays(query.to, 1), 0) } } : {}),
        // Mặc định chỉ hiện các lịch bảo trì chưa kết thúc.
        endAt: { gt: query.from ? vnDateMinuteToInstant(query.from, 0) : new Date() },
      },
      orderBy: { startAt: 'asc' },
    });
  }

  async create(ownerId: string, fieldId: string, input: CreateFieldBlockDto) {
    await this.ownership.getOwnedField(ownerId, fieldId);
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    if (endAt <= new Date()) throw new BadRequestException('Không thể khóa khoảng thời gian đã qua');
    if (endAt.getTime() - startAt.getTime() > MAX_BLOCK_DAYS * 24 * 3_600_000) {
      throw new BadRequestException(`Mỗi lần chỉ khóa tối đa ${MAX_BLOCK_DAYS} ngày`);
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const conflicts = await tx.booking.findMany({
            where: {
              fieldId,
              status: { in: ACTIVE_BOOKING_STATUSES },
              startAt: { lt: endAt },
              endAt: { gt: startAt },
            },
            select: {
              id: true,
              startAt: true,
              endAt: true,
              status: true,
              user: { select: { name: true, email: true } },
            },
            orderBy: { startAt: 'asc' },
          });

          if (conflicts.length > 0 && !input.rejectConflicting) {
            throw new ConflictException({
              statusCode: 409,
              message: `Có ${conflicts.length} đơn đặt trùng thời gian bảo trì`,
              conflicts,
            });
          }
          if (conflicts.length > 0) {
            await tx.booking.updateMany({
              where: { id: { in: conflicts.map((booking) => booking.id) } },
              data: {
                status: BookingStatus.REJECTED,
                rejectReason: `Sân bảo trì${input.reason ? `: ${input.reason}` : ''}`,
                decidedAt: new Date(),
              },
            });
          }

          const block = await tx.fieldBlock.create({
            data: { fieldId, startAt, endAt, reason: input.reason },
          });
          return { block, rejectedBookingIds: conflicts.map((booking) => booking.id) };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Lịch vừa thay đổi, vui lòng thử lại');
      }
      throw error;
    }
  }

  async remove(ownerId: string, blockId: string) {
    const block = await this.prisma.fieldBlock.findFirst({
      where: { id: blockId, field: { venue: { ownerId } } },
      select: { id: true },
    });
    if (!block) throw new NotFoundException('Không tìm thấy lịch bảo trì');
    await this.prisma.fieldBlock.delete({ where: { id: blockId } });
    return { deleted: true };
  }
}
