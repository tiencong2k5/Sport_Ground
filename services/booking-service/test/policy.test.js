import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertSlotCount,
  canTransition,
  cancelBlockedReason,
  ownerDecisionBlockedReason,
  parseContactInput,
  parseHoldInput,
} from '../src/policy.js';

const now = new Date('2026-12-20T10:00:00+07:00');
const fieldId = 'a0000000-0000-4000-8000-000000000007';

describe('parseHoldInput', () => {
  it('nhận khung giờ hợp lệ có múi giờ', () => {
    const input = parseHoldInput({ fieldId, startAt: '2026-12-20T18:00:00+07:00', endAt: '2026-12-20T19:00:00+07:00' }, now);
    assert.equal(input.startAt.toISOString(), '2026-12-20T11:00:00.000Z');
  });

  it('từ chối thiếu múi giờ, sai UUID, kết thúc trước bắt đầu', () => {
    assert.throws(() => parseHoldInput({ fieldId, startAt: '2026-12-20T18:00:00', endAt: '2026-12-20T19:00:00+07:00' }, now), { statusCode: 400 });
    assert.throws(() => parseHoldInput({ fieldId: 'abc', startAt: '2026-12-20T18:00:00Z', endAt: '2026-12-20T19:00:00Z' }, now), { statusCode: 400 });
    assert.throws(() => parseHoldInput({ fieldId, startAt: '2026-12-20T19:00:00Z', endAt: '2026-12-20T18:00:00Z' }, now), { statusCode: 400 });
  });

  it('QT6: không đặt giờ đã qua (422)', () => {
    assert.throws(() => parseHoldInput({ fieldId, startAt: '2026-12-20T08:00:00+07:00', endAt: '2026-12-20T09:00:00+07:00' }, now), { statusCode: 422, code: 'PAST_SLOT' });
  });
});

describe('assertSlotCount (QT1: tối đa 4 khung)', () => {
  const start = new Date('2026-12-20T11:00:00Z');
  it('4 khung 60 phút được phép', () => {
    assert.equal(assertSlotCount(start, new Date('2026-12-20T15:00:00Z'), 60), 4);
  });
  it('5 khung bị từ chối', () => {
    assert.throws(() => assertSlotCount(start, new Date('2026-12-20T16:00:00Z'), 60), { statusCode: 422, code: 'TOO_MANY_SLOTS' });
  });
  it('lệch khung bị từ chối', () => {
    assert.throws(() => assertSlotCount(start, new Date('2026-12-20T11:30:00Z'), 60), { statusCode: 422, code: 'MISALIGNED_SLOT' });
  });
});

describe('parseContactInput', () => {
  it('chuẩn hóa số điện thoại và cắt khoảng trắng', () => {
    assert.deepEqual(parseContactInput({ customerName: '  An  ', customerPhone: '091 234-5678' }), {
      customerName: 'An', customerPhone: '0912345678', note: null,
    });
  });
  it('từ chối số điện thoại sai', () => {
    assert.throws(() => parseContactInput({ customerName: 'An', customerPhone: '12345' }), { statusCode: 400 });
  });
});

describe('vòng đời đơn', () => {
  it('chỉ cho các bước chuyển hợp lệ', () => {
    assert.ok(canTransition('HOLD', 'PENDING'));
    assert.ok(canTransition('PENDING', 'CONFIRMED'));
    assert.ok(!canTransition('CANCELLED', 'CONFIRMED'));
    assert.ok(!canTransition('REJECTED', 'CANCELLED'));
  });
});

describe('QT4: quy định hủy', () => {
  it('PENDING hủy được trước giờ bắt đầu', () => {
    assert.equal(cancelBlockedReason({ status: 'PENDING', start_at: '2026-12-20T10:30:00+07:00' }, now), null);
  });
  it('CONFIRMED phải hủy trước ít nhất 2 giờ', () => {
    assert.equal(cancelBlockedReason({ status: 'CONFIRMED', start_at: '2026-12-20T13:00:00+07:00' }, now), null);
    assert.match(cancelBlockedReason({ status: 'CONFIRMED', start_at: '2026-12-20T11:30:00+07:00' }, now), /2 giờ/);
  });
  it('không hủy được khi đã bắt đầu hoặc đã bị từ chối', () => {
    assert.match(cancelBlockedReason({ status: 'PENDING', start_at: '2026-12-20T09:00:00+07:00' }, now), /bắt đầu/);
    assert.ok(cancelBlockedReason({ status: 'REJECTED', start_at: '2026-12-21T09:00:00+07:00' }, now));
  });
});

describe('QT5: chủ sân duyệt/từ chối', () => {
  it('chỉ xử lý đơn PENDING', () => {
    assert.equal(ownerDecisionBlockedReason({ status: 'PENDING', start_at: '2026-12-21T09:00:00+07:00' }, 'CONFIRMED', now), null);
    assert.ok(ownerDecisionBlockedReason({ status: 'CANCELLED', start_at: '2026-12-21T09:00:00+07:00' }, 'CONFIRMED', now));
  });
  it('không duyệt đơn đã quá giờ', () => {
    assert.ok(ownerDecisionBlockedReason({ status: 'PENDING', start_at: '2026-12-20T09:00:00+07:00' }, 'CONFIRMED', now));
  });
});
