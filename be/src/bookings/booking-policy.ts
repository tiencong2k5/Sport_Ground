import { BookingStatus } from '../generated/prisma/client';

/** Đơn đã xác nhận chỉ được hủy trước giờ chơi tối thiểu số giờ này */
export const CANCEL_DEADLINE_HOURS = 2;

export interface CancelCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * Quy định hủy đặt sân:
 * - Đơn chờ xác nhận (PENDING): hủy được bất cứ lúc nào trước giờ bắt đầu.
 * - Đơn đã xác nhận (CONFIRMED): hủy trước giờ bắt đầu ít nhất CANCEL_DEADLINE_HOURS giờ.
 * - Các trạng thái khác không hủy được.
 */
export function checkCancellable(
  booking: { status: BookingStatus; startAt: Date },
  now = new Date(),
): CancelCheck {
  if (
    booking.status !== BookingStatus.PENDING &&
    booking.status !== BookingStatus.CONFIRMED
  ) {
    return { allowed: false, reason: 'This booking cannot be cancelled' };
  }
  if (booking.startAt <= now) {
    return { allowed: false, reason: 'The booking has already started' };
  }
  const hoursLeft = (booking.startAt.getTime() - now.getTime()) / 3_600_000;
  if (
    booking.status === BookingStatus.CONFIRMED &&
    hoursLeft < CANCEL_DEADLINE_HOURS
  ) {
    return {
      allowed: false,
      reason: `Confirmed bookings must be cancelled at least ${CANCEL_DEADLINE_HOURS} hours in advance`,
    };
  }
  return { allowed: true };
}
