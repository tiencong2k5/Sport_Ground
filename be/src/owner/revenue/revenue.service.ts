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

// Doanh thu chỉ tính đơn đã xác nhận, theo ngày chơi (giờ VN).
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
      AND b."status" IN (${BookingStatus.CONFIRMED}::"BookingStatus", ${BookingStatus.COMPLETED}::"BookingStatus")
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

  async getOverview(ownerId: string) {
    const now = new Date();
    const today = toVnParts(now).date;
    const dayStart = vnDateMinuteToInstant(today, 0);
    const dayEnd = vnDateMinuteToInstant(addDays(today, 1), 0);
    const monthStart = vnDateMinuteToInstant(`${today.slice(0, 7)}-01`, 0);
    const nextMonthStart = vnDateMinuteToInstant(addDays(endOfMonth(today), 1), 0);
    const [stats] = await this.prisma.$queryRaw<Array<{
      todayRevenue: number;
      todayBookings: number;
      monthRevenue: number;
      monthBookings: number;
      pendingBookings: number;
      activeVenues: number;
      activeFields: number;
      maintenanceFields: number;
    }>>`
      SELECT
        COALESCE(SUM(b."totalPrice") FILTER (
          WHERE b."status" IN (${BookingStatus.CONFIRMED}::"BookingStatus", ${BookingStatus.COMPLETED}::"BookingStatus")
            AND b."startAt" >= ${dayStart} AND b."startAt" < ${dayEnd}
        ), 0)::float8 AS "todayRevenue",
        COUNT(*) FILTER (
          WHERE b."status" IN (${BookingStatus.CONFIRMED}::"BookingStatus", ${BookingStatus.COMPLETED}::"BookingStatus")
            AND b."startAt" >= ${dayStart} AND b."startAt" < ${dayEnd}
        )::int AS "todayBookings",
        COALESCE(SUM(b."totalPrice") FILTER (
          WHERE b."status" IN (${BookingStatus.CONFIRMED}::"BookingStatus", ${BookingStatus.COMPLETED}::"BookingStatus")
            AND b."startAt" >= ${monthStart} AND b."startAt" < ${nextMonthStart}
        ), 0)::float8 AS "monthRevenue",
        COUNT(*) FILTER (
          WHERE b."status" IN (${BookingStatus.CONFIRMED}::"BookingStatus", ${BookingStatus.COMPLETED}::"BookingStatus")
            AND b."startAt" >= ${monthStart} AND b."startAt" < ${nextMonthStart}
        )::int AS "monthBookings",
        (
          SELECT COUNT(*)::int
          FROM "Booking" pending
          JOIN "SportField" pendingField ON pendingField."id" = pending."fieldId"
          JOIN "CourtComplex" pendingComplex ON pendingComplex."id" = pendingField."complexId"
          WHERE pendingComplex."ownerId" = ${ownerId}::uuid
            AND pending."status" = ${BookingStatus.PENDING}::"BookingStatus"
            AND pending."endAt" > ${now}
        ) AS "pendingBookings",
        (
          SELECT COUNT(*)::int FROM "CourtComplex" c
          WHERE c."ownerId" = ${ownerId}::uuid AND c."status" = 'ACTIVE'
        ) AS "activeVenues",
        (
          SELECT COUNT(*)::int
          FROM "SportField" sf JOIN "CourtComplex" c ON c."id" = sf."complexId"
          WHERE c."ownerId" = ${ownerId}::uuid AND c."status" = 'ACTIVE' AND sf."isActive" = TRUE
        ) AS "activeFields",
        (
          SELECT COUNT(DISTINCT sf."id")::int
          FROM "SportField" sf JOIN "CourtComplex" c ON c."id" = sf."complexId"
          WHERE c."ownerId" = ${ownerId}::uuid AND c."status" = 'ACTIVE' AND sf."isActive" = TRUE
            AND EXISTS (
              SELECT 1 FROM "CourtBlock" block
              WHERE block."fieldId" = sf."id" AND block."status" = 'ACTIVE'
                AND block."startAt" <= ${now} AND block."endAt" > ${now}
            )
        ) AS "maintenanceFields"
      FROM "Booking" b
      JOIN "SportField" f ON f."id" = b."fieldId"
      JOIN "CourtComplex" c ON c."id" = f."complexId"
      WHERE c."ownerId" = ${ownerId}::uuid
    `;
    return {
      today: { revenue: stats.todayRevenue, bookings: stats.todayBookings },
      month: { revenue: stats.monthRevenue, bookings: stats.monthBookings },
      pendingBookings: stats.pendingBookings,
      activeVenues: stats.activeVenues,
      activeFields: stats.activeFields,
      maintenanceFields: stats.maintenanceFields,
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
