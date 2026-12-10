import { BookingStatus } from '../generated/prisma/client';

export const MAX_BOOKING_SLOTS = 4;
export const CONFIRMED_CANCELLATION_NOTICE_MS = 2 * 60 * 60 * 1000;

export type BookingLifecycleStatus = Extract<
  BookingStatus,
  'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'REJECTED'
>;

const bookingTransitions: Record<BookingLifecycleStatus, readonly BookingLifecycleStatus[]> = {
  [BookingStatus.PENDING]: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED, BookingStatus.REJECTED],
  [BookingStatus.CONFIRMED]: [BookingStatus.COMPLETED, BookingStatus.CANCELLED],
  [BookingStatus.COMPLETED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.REJECTED]: [],
};

export function isBookingLifecycleStatus(value: string): value is BookingLifecycleStatus {
  return Object.hasOwn(bookingTransitions, value);
}

export function canTransitionBooking(
  current: BookingLifecycleStatus,
  next: BookingLifecycleStatus,
): boolean {
  return bookingTransitions[current].includes(next);
}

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
  return status === BookingStatus.COMPLETED && endAt <= now;
}
