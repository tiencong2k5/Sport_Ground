import { BookingStatus } from '../generated/prisma/client';

/** Chỉ đánh giá được đơn đã xác nhận, đã chơi xong và chưa đánh giá */
export function canReview(
  booking: { status: BookingStatus; endAt: Date; review?: unknown },
  now = new Date(),
) {
  return (
    (booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.COMPLETED) &&
    booking.endAt <= now &&
    !booking.review
  );
}
