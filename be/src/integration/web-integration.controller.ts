import {
  BadRequestException, Body, CanActivate, Controller, ExecutionContext, Get,
  Injectable, Param, ParseUUIDPipe, Post, Query, UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { IsObject, IsString, Matches, isUUID } from 'class-validator';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { FieldsService } from '../fields/fields.service';
import { PrismaService } from '../prisma/prisma.service';
import { BookingStatus, HoldStatus, Prisma } from '../generated/prisma/client';
import { ownerOpenApi } from '../owner/standalone/owner-standalone.openapi';
import { vnDateMinuteToInstant } from '../owner/common/vn-time';

@Injectable()
export class ServiceTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const supplied = context.switchToHttp().getRequest<{ headers: Record<string, string> }>().headers['x-owner-service-token'];
    const expected = process.env.OWNER_SERVICE_TOKEN;
    const a = Buffer.from(supplied ?? '');
    const b = Buffer.from(expected ?? '');
    if (!expected || b.length < 24 || a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Service authorization required');
    }
    return true;
  }
}

export class ProjectionInput {
  @IsString() @Matches(/^\d{1,19}$/) eventId: string;
  @IsObject() booking: Record<string, unknown>;
}

@Controller('internal/web')
@UseGuards(ServiceTokenGuard)
export class WebIntegrationController {
  constructor(private readonly db: PrismaService, private readonly fields: FieldsService) {}

  @Get('session') @UseGuards(JwtAuthGuard)
  session(@CurrentUser() user: AuthenticatedUser) { return user; }

  @Get('fields/:fieldId')
  field(@Param('fieldId', ParseUUIDPipe) fieldId: string) { return this.fields.findById(fieldId); }

  @Get('reviews')
  async reviews(@Query('ids') ids = '') {
    const list = ids.split(',').filter(Boolean);
    if (list.length > 50 || list.some((id) => !isUUID(id))) throw new BadRequestException('Invalid booking IDs');
    return this.db.review.findMany({ where: { bookingId: { in: list } }, select: { bookingId: true, rating: true } });
  }

  @Post('projections')
  async project(@Body() input: ProjectionInput) {
    const row = input.booking;
    const id = String(row.id ?? '');
    const userId = String(row.user_id ?? '');
    const fieldId = String(row.field_id ?? '');
    const status = String(row.status ?? '');
    const states = ['HOLD', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'RELEASED', 'EXPIRED'];
    const startAt = new Date(String(row.start_at));
    const endAt = new Date(String(row.end_at));
    const sequence = BigInt(input.eventId);
    if (![id, userId, fieldId].every((value) => isUUID(value)) || !states.includes(status) ||
        !Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime()) || endAt <= startAt ||
        sequence > 9223372036854775807n) throw new BadRequestException('Invalid projection');

    return this.db.$transaction(async (tx) => {
      // The lock and cursor make duplicate/out-of-order HTTP delivery harmless.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
      const cursor = await tx.bookingProjectionCursor.findUnique({ where: { id } });
      if (cursor && cursor.sequence >= sequence) return { applied: false };
      if (['HOLD', 'RELEASED', 'EXPIRED'].includes(status)) {
        const holdStatus = status === 'HOLD' ? HoldStatus.ACTIVE : status === 'EXPIRED' ? HoldStatus.EXPIRED : HoldStatus.RELEASED;
        const expiresAt = new Date(String(row.hold_expires_at));
        if (!Number.isFinite(expiresAt.getTime())) throw new BadRequestException('Invalid hold expiry');
        // Stage one precedes Owner validation: a rejected/nonexistent field can
        // legitimately appear here without a quote. Acknowledge that event but
        // only materialize holds whose field snapshot was accepted by Owner.
        // Otherwise one foreign-key failure would block the global outbox.
        if (row.field_snapshot) {
          await tx.bookingHold.upsert({ where: { id },
            create: { id, userId, fieldId, startAt, endAt, expiresAt, status: holdStatus },
            update: { status: holdStatus, expiresAt },
          });
        }
      } else {
        const totalPrice = Number(row.total_price);
        if (!Number.isFinite(totalPrice) || totalPrice < 0) throw new BadRequestException('Invalid booking price');
        const previous = await tx.booking.findUnique({ where: { id }, select: { status: true } });
        const data = {
          bookingCode: String(row.code), userId, fieldId, startAt, endAt,
          totalDuration: (endAt.getTime() - startAt.getTime()) / 60_000,
          status: status as BookingStatus, totalPrice: new Prisma.Decimal(totalPrice.toFixed(2)),
          customerName: row.customer_name ? String(row.customer_name) : null,
          customerPhone: row.customer_phone ? String(row.customer_phone) : null,
          customerEmail: row.customer_email ? String(row.customer_email) : null,
          customerNote: row.note ? String(row.note) : null,
          cancellationReason: row.status_reason ? String(row.status_reason) : null,
          ...(status === 'COMPLETED' ? { completedAt: new Date(String(row.updated_at)) } : {}),
        };
        await tx.booking.upsert({ where: { id }, create: { id, ...data }, update: data });
        await tx.bookingHold.updateMany({ where: { id }, data: { status: HoldStatus.CONVERTED, bookingId: id } });
        if (Array.isArray(row.price_segments)) {
          await tx.bookingSlot.deleteMany({ where: { bookingId: id } });
          for (const segment of row.price_segments as Array<{ date: string; startMinute: number; endMinute: number; pricePerHour: number; amount: number }>) {
            await tx.bookingSlot.create({ data: {
              id: randomUUID(), bookingId: id,
              startAt: vnDateMinuteToInstant(segment.date, segment.startMinute),
              endAt: vnDateMinuteToInstant(segment.date, segment.endMinute),
              unitPrice: segment.pricePerHour, subtotal: segment.amount,
            } });
          }
        }
        if (previous?.status !== status) {
          await tx.bookingStatusHistory.create({ data: { id: randomUUID(), bookingId: id,
            oldStatus: previous?.status ?? null, newStatus: status as BookingStatus,
            reason: row.status_reason ? String(row.status_reason) : 'Replicated from Booking Service',
          } });
          const field = await tx.sportField.findUniqueOrThrow({ where: { id: fieldId }, select: { complex: { select: { ownerId: true } } } });
          await tx.notification.createMany({ data: [...new Set([userId, field.complex.ownerId])].map((who) => ({
            id: randomUUID(), userId: who, title: 'Cập nhật đơn đặt sân', content: `Đơn ${row.code}: ${status}`,
            type: `BOOKING_${status}`, referenceId: id, referenceType: 'BOOKING',
          })) });
        }
      }
      await tx.bookingProjectionCursor.upsert({ where: { id }, create: { id, sequence }, update: { sequence } });
      return { applied: true };
    });
  }
}

@Controller()
export class WebOpenApiController {
  @Get('openapi.json') openApi() { return ownerOpenApi; }
}
