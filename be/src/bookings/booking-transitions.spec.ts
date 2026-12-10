import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingStatus } from '../generated/prisma/client';
import { canTransitionBooking, isBookingLifecycleStatus } from './booking-policy';

describe('booking status transitions', () => {
  it('accepts only known lifecycle states', () => {
    assert.equal(isBookingLifecycleStatus('PENDING'), true);
    assert.equal(isBookingLifecycleStatus('HOLD'), false);
  });

  it('allows valid pending, confirmed and terminal transitions', () => {
    assert.equal(canTransitionBooking(BookingStatus.PENDING, BookingStatus.CONFIRMED), true);
    assert.equal(canTransitionBooking(BookingStatus.CONFIRMED, BookingStatus.COMPLETED), true);
    assert.equal(canTransitionBooking(BookingStatus.COMPLETED, BookingStatus.CANCELLED), false);
    assert.equal(canTransitionBooking(BookingStatus.REJECTED, BookingStatus.CONFIRMED), false);
  });
});
