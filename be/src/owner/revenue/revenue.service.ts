import { BadRequestException, Injectable } from '@nestjs/common';
import { BookingStatus, Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { addDays, isValidDateString, toVnParts, vnDateMinuteToInstant } from '../common/vn-time';
import { RevenueQueryDto } from './revenue.dto';

export interface PeriodRow {
  period: string;
  revenue: number;
  bookings: number;
}

export interface FieldRow {
  fieldId: string;
  fieldName: string;
  venueId: string;
  venueName: string;
  revenue: number;
  bookings: number;
}

const MAX_DAYS = 366;
const MAX_MONTHS = 36;

/**
 * Doanh thu = tổng `totalPrice` của các đơn đã xác nhận, tính theo ngày chơi
 * (startAt, giờ VN). Đơn chờ duyệt / bị từ chối / đã hủy không được tính.
 */
@Injectable()
export class RevenueService {
  constructor(private readonly prisma: PrismaService) {}

  async getRevenue(ownerId: string, query: RevenueQueryDto) {
    const groupBy = query.groupBy ?? 'day';
    const today = toVnParts(new Date()).date;
    const from =
      query.from ?? (groupBy === 'day' ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`);
    const to = query.to ?? (groupBy === 'day' ? endOfMonth(today) : `${today.slice(0, 4)}-12-31`);
    if (!isValidDateString(from) || !isValidDateString(to) || to < from) {
      throw new BadRequestException('Khoảng ngày không hợp lệ');
    }

    const periods = groupBy === 'day' ? listDays(from, to) : listMonths(from, to);
    if (groupBy === 'day' && periods.length > MAX_DAYS) {
      throw new BadRequestException(`Thống kê theo ngày tối đa ${MAX_DAYS} ngày`);
    }
    if (groupBy === 'month' && periods.length > MAX_MONTHS) {
      throw new BadRequestException(`Thống kê theo tháng tối đa ${MAX_MONTHS} tháng`);
    }

    const rangeStart = vnDateMinuteToInstant(from, 0);
    const rangeEnd = vnDateMinuteToInstant(addDays(to, 1), 0);
    const filters = Prisma.sql`
      c."ownerId" = ${ownerId}::uuid
      AND b."status" = ${BookingStatus.CONFIRMED}::"BookingStatus"
      AND b."startAt" >= ${rangeStart}
      AND b."startAt" < ${rangeEnd}
      ${query.venueId ? Prisma.sql`AND c."id" = ${query.venueId}::uuid` : Prisma.empty}
      ${query.fieldId ? Prisma.sql`AND f."id" = ${query.fieldId}::uuid` : Prisma.empty}
    `;
    const format = groupBy === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';

    const [periodRows, fieldRows] = await Promise.all([
      this.prisma.$queryRaw<PeriodRow[]>`
        SELECT to_char(b."startAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', ${format}) AS period,
               COALESCE(SUM(b."totalPrice"), 0)::float8 AS revenue,
               COUNT(*)::int AS bookings
        FROM "Booking" b
        JOIN "SportField" f ON f."id" = b."fieldId"
        JOIN "CourtComplex" c ON c."id" = f."complexId"
        WHERE ${filters}
        GROUP BY period
        ORDER BY period`,
      this.prisma.$queryRaw<FieldRow[]>`
        SELECT f."id" AS "fieldId", f."name" AS "fieldName",
               c."id" AS "venueId", c."name" AS "venueName",
               COALESCE(SUM(b."totalPrice"), 0)::float8 AS revenue,
               COUNT(*)::int AS bookings
        FROM "Booking" b
        JOIN "SportField" f ON f."id" = b."fieldId"
        JOIN "CourtComplex" c ON c."id" = f."complexId"
        WHERE ${filters}
        GROUP BY f."id", f."name", c."id", c."name"
        ORDER BY revenue DESC`,
    ]);

    // Điền 0 cho các ngày/tháng không có đơn để biểu đồ liền mạch.
    const byPeriod = new Map(periodRows.map((row) => [row.period, row]));
    const series = periods.map((period) => ({
      period,
      revenue: byPeriod.get(period)?.revenue ?? 0,
      bookings: byPeriod.get(period)?.bookings ?? 0,
    }));

    return {
      groupBy,
      from,
      to,
      totalRevenue: series.reduce((sum, row) => sum + row.revenue, 0),
      totalBookings: series.reduce((sum, row) => sum + row.bookings, 0),
      series,
      byField: fieldRows,
    };
  }

  /** Số liệu nhanh cho trang tổng quan của chủ sân. */
  async getOverview(ownerId: string) {
    const today = toVnParts(new Date()).date;
    const [todayStats, monthStats, pending, venues, fields, maintenanceFields] = await Promise.all([
      this.getRevenue(ownerId, { groupBy: 'day', from: today, to: today }),
      this.getRevenue(ownerId, { groupBy: 'day' }),
      this.prisma.booking.count({
        where: {
          status: BookingStatus.PENDING,
          endAt: { gt: new Date() },
          field: { complex: { ownerId } },
        },
      }),
      this.prisma.courtComplex.count({ where: { ownerId, status: 'ACTIVE' } }),
      this.prisma.sportField.count({
        where: { isActive: true, complex: { ownerId, status: 'ACTIVE' } },
      }),
      this.prisma.sportField.count({ where: {
        isActive: true,
        complex: { ownerId, status: 'ACTIVE' },
        blocks: { some: { status: 'ACTIVE', startAt: { lte: new Date() }, endAt: { gt: new Date() } } },
      } }),
    ]);
    return {
      today: { revenue: todayStats.totalRevenue, bookings: todayStats.totalBookings },
      month: { revenue: monthStats.totalRevenue, bookings: monthStats.totalBookings },
      pendingBookings: pending,
      activeVenues: venues,
      activeFields: fields,
      maintenanceFields,
    };
  }
}

function endOfMonth(date: string): string {
  const [year, month] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${date.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
}

function listDays(from: string, to: string): string[] {
  const result: string[] = [];
  for (let date = from; date <= to && result.length <= MAX_DAYS; date = addDays(date, 1)) {
    result.push(date);
  }
  return result;
}

function listMonths(from: string, to: string): string[] {
  const result: string[] = [];
  let [year, month] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  while ((year < toYear || (year === toYear && month <= toMonth)) && result.length <= MAX_MONTHS) {
    result.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}
