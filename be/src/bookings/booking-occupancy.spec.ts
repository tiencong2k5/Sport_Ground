import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isOverlapViolation } from './booking-occupancy';

describe('isOverlapViolation', () => {
  it('nhận ra lỗi 23P01 bọc trong driver adapter', () => {
    assert.equal(
      isOverlapViolation({
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '23P01' } } },
      }),
      true,
    );
    assert.equal(
      isOverlapViolation(
        new Error('violates exclusion constraint "Booking_no_overlap"'),
      ),
      true,
    );
  });

  it('bỏ qua lỗi khác', () => {
    assert.equal(isOverlapViolation({ code: 'P2002' }), false);
    assert.equal(isOverlapViolation(null), false);
  });
});
