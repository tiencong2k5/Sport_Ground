import * as assert from 'node:assert/strict';
import { describe, it } from '@jest/globals';
import { BookingStatus } from '../generated/prisma/client';
import {
  canCancelBooking,
  canReviewBooking,
  isValidBookingSlotCount,
} from './booking-policy';

describe('booking policy', () => {
  const now = new Date('2026-07-01T10:00:00.000Z');

  it('allows pending cancellation only before the start time', () => {
    assert.equal(
      canCancelBooking(BookingStatus.PENDING, new Date(now.getTime() + 1), now),
      true,
    );
    assert.equal(canCancelBooking(BookingStatus.PENDING, now, now), false);
  });

  it('allows confirmed cancellation at the two-hour boundary, but not after it', () => {
    assert.equal(
      canCancelBooking(
        BookingStatus.CONFIRMED,
        new Date(now.getTime() + 2 * 60 * 60 * 1000),
        now,
      ),
      true,
    );
    assert.equal(
      canCancelBooking(
        BookingStatus.CONFIRMED,
        new Date(now.getTime() + 2 * 60 * 60 * 1000 + 1),
        now,
      ),
      true,
    );
    assert.equal(canCancelBooking(BookingStatus.CANCELLED, now, now), false);
    assert.equal(
      canCancelBooking(
        BookingStatus.CONFIRMED,
        new Date(now.getTime() + 2 * 60 * 60 * 1000 - 1),
        now,
      ),
      false,
    );
  });

  it('limits one booking to four whole slots', () => {
    assert.equal(isValidBookingSlotCount(0), false);
    assert.equal(isValidBookingSlotCount(-1), false);
    assert.equal(isValidBookingSlotCount(1), true);
    assert.equal(isValidBookingSlotCount(4), true);
    assert.equal(isValidBookingSlotCount(5), false);
    assert.equal(isValidBookingSlotCount(2.5), false);
    assert.equal(isValidBookingSlotCount(Number.NaN), false);
  });

  it('allows reviews for completed or ended confirmed bookings only', () => {
    assert.equal(
      canReviewBooking(
        BookingStatus.COMPLETED,
        new Date(now.getTime() - 1),
        now,
      ),
      true,
    );
    assert.equal(canReviewBooking(BookingStatus.COMPLETED, now, now), true);
    assert.equal(canReviewBooking(BookingStatus.CONFIRMED, now, now), true);
    assert.equal(canReviewBooking(BookingStatus.PENDING, now, now), false);
    assert.equal(
      canReviewBooking(
        BookingStatus.COMPLETED,
        new Date(now.getTime() + 1),
        now,
      ),
      false,
    );
  });
});
