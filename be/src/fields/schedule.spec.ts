import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addDays,
  buildDaySlots,
  vnDateString,
  vnDateTime,
  vnMinuteOfDay,
} from './schedule';

describe('schedule', () => {
  it('chuyển ngày giờ Việt Nam sang UTC', () => {
    assert.equal(
      vnDateTime('2026-12-01', 18 * 60).toISOString(),
      '2026-12-01T11:00:00.000Z',
    );
    assert.equal(
      vnDateTime('2026-12-01', 5 * 60).toISOString(),
      '2026-11-30T22:00:00.000Z',
    );
  });

  it('lấy ngày và phút theo giờ Việt Nam', () => {
    const instant = new Date('2026-11-30T22:30:00.000Z');
    assert.equal(vnDateString(instant), '2026-12-01');
    assert.equal(vnMinuteOfDay(instant), 5 * 60 + 30);
  });

  it('cộng ngày qua tháng và năm', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  });

  it('sinh khung giờ từ 05:00 đến 23:00', () => {
    const slots = buildDaySlots('2026-12-01');
    assert.equal(slots.length, 18);
    assert.equal(slots[0].startTime, '05:00');
    assert.equal(slots.at(-1)?.endTime, '23:00');
  });
});
