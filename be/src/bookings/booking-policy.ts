import { BookingStatus } from '../generated/prisma/client';

export const MAX_BOOKING_SLOTS = 4;
export const CONFIRMED_CANCELLATION_NOTICE_MS = 2 * 60 * 60 * 1000;

export function isValidBookingSlotCount(slotCount: number): boolean {
  return Number.isInteger(slotCount) && slotCount >= 1 && slotCount <= MAX_BOOKING_SLOTS;
}

export function canCancelBooking(
  status: BookingStatus,
  startAt: Date,
  now: Date,
): boolean {
  const minutesUntilStart = startAt.getTime() - now.getTime();
  if (status === BookingStatus.PENDING) return minutesUntilStart > 0;
  return (
    status === BookingStatus.CONFIRMED &&
    minutesUntilStart >= CONFIRMED_CANCELLATION_NOTICE_MS
  );
}

export function canReviewBooking(
  status: BookingStatus,
  endAt: Date,
  now: Date,
): boolean {
  // A confirmed reservation is reviewable once its booked time has ended,
  // even when the owner has not yet used the separate completion action.
  return (
    (status === BookingStatus.COMPLETED || status === BookingStatus.CONFIRMED) &&
    endAt <= now
  );
}
