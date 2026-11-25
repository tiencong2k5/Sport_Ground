// Chạy: npm run test:owner
import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DayType } from '../../generated/prisma/client';
import { dayOfWeekOf, isValidDateString, toVnParts, vnDateMinuteToInstant } from '../common/vn-time';
import { calculatePrice, findPriceRuleError, PriceRuleLike } from './price-calculator';

const rules: PriceRuleLike[] = [
  { dayType: DayType.WEEKDAY, startMinute: 17 * 60, endMinute: 21 * 60, pricePerHour: 450_000, label: 'Giờ vàng' },
  { dayType: DayType.WEEKEND, startMinute: 6 * 60, endMinute: 17 * 60, pricePerHour: 400_000, label: 'Cuối tuần' },
  { dayType: DayType.WEEKEND, startMinute: 17 * 60, endMinute: 23 * 60, pricePerHour: 500_000, label: 'Giờ vàng CT' },
];
const at = (date: string, hour: number, minute = 0) => vnDateMinuteToInstant(date, hour * 60 + minute);
const price = (start: Date, end: Date) => calculatePrice(300_000, rules, start, end);

describe('vn-time', () => {
  it('chuyển đổi giờ VN <-> UTC', () => {
    assert.equal(dayOfWeekOf('2026-11-25'), 3); // thứ Tư
    assert.equal(at('2026-11-25', 18).toISOString(), '2026-11-25T11:00:00.000Z');
    assert.deepEqual(toVnParts(new Date('2026-11-25T17:30:00Z')), {
      date: '2026-11-26',
      dayOfWeek: 4,
      minute: 30,
    });
  });

  it('kiểm tra ngày hợp lệ', () => {
    assert.equal(isValidDateString('2026-02-28'), true);
    assert.equal(isValidDateString('2026-02-30'), false);
    assert.equal(isValidDateString('26-2-1'), false);
  });
});

describe('calculatePrice', () => {
  it('ngày thường ngoài giờ vàng dùng giá mặc định', () => {
    assert.equal(price(at('2026-11-25', 8), at('2026-11-25', 10)).totalPrice, 600_000);
  });

  it('khoảng vắt qua giờ vàng được tính tách đoạn', () => {
    const quote = price(at('2026-11-25', 16), at('2026-11-25', 18));
    assert.equal(quote.totalPrice, 750_000);
    assert.deepEqual(
      quote.segments.map((segment) => segment.pricePerHour),
      [300_000, 450_000],
    );
  });

  it('tính theo phút cho khung 30 phút', () => {
    assert.equal(price(at('2026-11-25', 17), at('2026-11-25', 17, 30)).totalPrice, 225_000);
  });

  it('cuối tuần dùng bảng giá cuối tuần', () => {
    assert.equal(price(at('2026-11-28', 16), at('2026-11-28', 18)).totalPrice, 900_000);
  });

  it('khoảng qua nửa đêm từ thứ Sáu sang thứ Bảy', () => {
    const quote = price(at('2026-11-27', 23), at('2026-11-28', 1));
    assert.equal(quote.totalPrice, 600_000);
    assert.deepEqual(
      quote.segments.map((segment) => segment.dayType),
      [DayType.WEEKDAY, DayType.WEEKEND],
    );
  });

  it('khoảng rỗng hoặc ngược trả về 0', () => {
    assert.equal(price(at('2026-11-25', 10), at('2026-11-25', 9)).totalPrice, 0);
  });
});

describe('findPriceRuleError', () => {
  it('chấp nhận bảng giá hợp lệ', () => {
    assert.equal(findPriceRuleError(rules), null);
  });

  it('phát hiện khung giá chồng nhau', () => {
    const overlap = [...rules, { dayType: DayType.WEEKDAY, startMinute: 20 * 60, endMinute: 22 * 60, pricePerHour: 1, label: null }];
    assert.match(findPriceRuleError(overlap) ?? '', /chồng/);
  });

  it('bắt buộc bội số 30 phút', () => {
    const bad = [{ dayType: DayType.WEEKDAY, startMinute: 1015, endMinute: 1260, pricePerHour: 1, label: null }];
    assert.match(findPriceRuleError(bad) ?? '', /30 phút/);
  });
});
