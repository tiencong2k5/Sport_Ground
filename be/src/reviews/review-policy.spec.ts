import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingStatus } from '../generated/prisma/client';
import { canReview } from './review-policy';

describe('canReview', () => {
  const now = new Date('2026-12-01T20:00:00+07:00');
  const ended = new Date('2026-12-01T19:00:00+07:00');
  const later = new Date('2026-12-01T21:00:00+07:00');

  it('đánh giá được đơn đã xác nhận và đã chơi xong', () => {
    assert.equal(
      canReview({ status: BookingStatus.CONFIRMED, endAt: ended }, now),
      true,
    );
  });

  it('không đánh giá đơn chưa chơi, chưa xác nhận hoặc đã đánh giá', () => {
    assert.equal(
      canReview({ status: BookingStatus.CONFIRMED, endAt: later }, now),
      false,
    );
    assert.equal(
      canReview({ status: BookingStatus.PENDING, endAt: ended }, now),
      false,
    );
    assert.equal(
      canReview(
        { status: BookingStatus.CONFIRMED, endAt: ended, review: { rating: 5 } },
        now,
      ),
      false,
    );
  });
});
