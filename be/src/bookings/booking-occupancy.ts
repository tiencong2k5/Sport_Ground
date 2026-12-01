import { BookingStatus, Prisma } from '../generated/prisma/client';

/** Điều kiện các đơn đang chiếm khung giờ của sân (dùng cho lịch trống, tìm kiếm, đặt sân) */
export function occupyingBookingWhere(): Prisma.BookingWhereInput {
  return { status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] } };
}

/** Điều kiện đơn giao với khoảng [startAt, endAt) */
export function overlapsWhere(
  startAt: Date,
  endAt: Date,
): Prisma.BookingWhereInput {
  return { startAt: { lt: endAt }, endAt: { gt: startAt } };
}

export const BOOKING_OVERLAP_CONSTRAINT = 'Booking_no_overlap';

/**
 * Lỗi vi phạm exclusion constraint chống trùng lịch (SQLSTATE 23P01).
 * Driver adapter của Prisma bọc lỗi Postgres nhiều lớp nên dò cả code và tên constraint.
 */
export function isOverlapViolation(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 4) return false;
  const record = error as Record<string, unknown>;
  if (record.code === '23P01' || record.originalCode === '23P01') return true;
  if (
    typeof record.message === 'string' &&
    record.message.includes(BOOKING_OVERLAP_CONSTRAINT)
  ) {
    return true;
  }
  return ['cause', 'meta', 'driverAdapterError'].some((key) =>
    isOverlapViolation(record[key], depth + 1),
  );
}
