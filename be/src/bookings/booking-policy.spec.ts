import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingStatus } from '../generated/prisma/client';
import { checkCancellable } from './booking-policy';

describe('checkCancellable', () => {
  const now = new Date('2026-12-01T10:00:00+07:00');
  const startIn = (hours: number) =>
    new Date(now.getTime() + hours * 3_600_000);

  it('đơn chờ xác nhận hủy được trước giờ chơi', () => {
    const result = checkCancellable(
      { status: BookingStatus.PENDING, startAt: startIn(0.5) },
      now,
    );
    assert.equal(result.allowed, true);
  });

  it('đơn đã xác nhận phải hủy trước 2 giờ', () => {
    assert.equal(
      checkCancellable(
        { status: BookingStatus.CONFIRMED, startAt: startIn(3) },
        now,
      ).allowed,
      true,
    );
    assert.equal(
      checkCancellable(
        { status: BookingStatus.CONFIRMED, startAt: startIn(1) },
        now,
      ).allowed,
      false,
    );
  });

  it('không hủy đơn đã bắt đầu hoặc đã hủy', () => {
    assert.equal(
      checkCancellable(
        { status: BookingStatus.PENDING, startAt: startIn(-1) },
        now,
      ).allowed,
      false,
    );
    assert.equal(
      checkCancellable(
        { status: BookingStatus.CANCELLED, startAt: startIn(5) },
        now,
      ).allowed,
      false,
    );
  });
});
