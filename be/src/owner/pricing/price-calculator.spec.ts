import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  dayOfWeekOf,
  isValidDateString,
  toVnParts,
  vnDateMinuteToInstant,
} from '../common/vn-time';
import {
  calculatePrice,
  findPriceRuleError,
  PriceRuleLike,
} from './price-calculator';

const activeRule = {
  priority: 0,
  status: 'ACTIVE',
  effectiveFrom: null,
  effectiveTo: null,
};
const rules: PriceRuleLike[] = [
  {
    ...activeRule,
    dayOfWeek: null,
    startMinute: 0,
    endMinute: 24 * 60,
    pricePerHour: 300_000,
    name: 'Base rate',
  },
  {
    ...activeRule,
    dayOfWeek: 3,
    startMinute: 17 * 60,
    endMinute: 21 * 60,
    pricePerHour: 450_000,
    name: 'Giờ vàng',
    priority: 10,
  },
  {
    ...activeRule,
    dayOfWeek: 6,
    startMinute: 6 * 60,
    endMinute: 17 * 60,
    pricePerHour: 400_000,
    name: 'Cuối tuần',
    priority: 10,
  },
  {
    ...activeRule,
    dayOfWeek: 6,
    startMinute: 17 * 60,
    endMinute: 23 * 60,
    pricePerHour: 500_000,
    name: 'Giờ vàng cuối tuần',
    priority: 10,
  },
];
const at = (date: string, hour: number, minute = 0) =>
  vnDateMinuteToInstant(date, hour * 60 + minute);
const price = (start: Date, end: Date) => calculatePrice(rules, start, end);

describe('vn-time', () => {
  it('chuyển đổi giờ VN và UTC', () => {
    assert.equal(dayOfWeekOf('2026-11-25'), 3);
    assert.equal(at('2026-11-25', 18).toISOString(), '2026-11-25T11:00:00.000Z');
    assert.deepEqual(toVnParts(new Date('2026-11-25T17:30:00Z')), {
      date: '2026-11-26',
      dayOfWeek: 4,
      minute: 30,
    });
  });

  it('chỉ chấp nhận ngày lịch hợp lệ', () => {
    assert.equal(isValidDateString('2026-02-28'), true);
    assert.equal(isValidDateString('2026-02-30'), false);
    assert.equal(isValidDateString('2024-02-29'), true);
    assert.equal(isValidDateString('2025-02-29'), false);
    assert.equal(isValidDateString('2026-00-10'), false);
    assert.equal(isValidDateString('2026-13-10'), false);
    assert.equal(isValidDateString('2026-01-00'), false);
    assert.equal(isValidDateString('2026-01-32'), false);
    assert.equal(isValidDateString('26-01-01'), false);
  });

  it('chuyển các mốc nửa đêm Việt Nam sang instant UTC', () => {
    assert.equal(vnDateMinuteToInstant('2026-11-25', 0).toISOString(), '2026-11-24T17:00:00.000Z');
    assert.equal(vnDateMinuteToInstant('2026-11-25', 1439).toISOString(), '2026-11-25T16:59:00.000Z');
    assert.equal(vnDateMinuteToInstant('2026-11-25', 1440).toISOString(), '2026-11-25T17:00:00.000Z');
    assert.equal(vnDateMinuteToInstant('2026-11-25', -1).toISOString(), '2026-11-24T16:59:00.000Z');
  });

  it('chuyển instant về ngày/giờ Việt Nam qua ranh giới ngày', () => {
    assert.deepEqual(toVnParts(new Date('2026-11-24T16:59:00.000Z')), {
      date: '2026-11-24', dayOfWeek: 2, minute: 1439,
    });
    assert.deepEqual(toVnParts(new Date('2026-11-24T17:00:00.000Z')), {
      date: '2026-11-25', dayOfWeek: 3, minute: 0,
    });
  });
});

describe('calculatePrice', () => {
  it('dùng giá ngày thường khi không có quy tắc ưu tiên', () => {
    assert.equal(price(at('2026-11-25', 8), at('2026-11-25', 10)).totalPrice, 600_000);
  });

  it('chia khoảng thời gian khi thay đổi quy tắc giá', () => {
    const quote = price(at('2026-11-25', 16), at('2026-11-25', 18));
    assert.equal(quote.totalPrice, 750_000);
    assert.deepEqual(quote.segments.map((segment) => segment.pricePerHour), [300_000, 450_000]);
  });

  it('chia cả điểm bắt đầu và kết thúc của rule giờ vàng', () => {
    const quote = price(at('2026-11-25', 16), at('2026-11-25', 22));
    assert.deepEqual(quote.segments.map(({ startMinute, endMinute }) => [startMinute, endMinute]), [
      [960, 1020], [1020, 1260], [1260, 1320],
    ]);
    assert.equal(quote.totalPrice, 2_400_000);
  });

  it('tính theo phút thay vì làm tròn theo giờ', () => {
    assert.equal(price(at('2026-11-25', 17), at('2026-11-25', 17, 30)).totalPrice, 225_000);
  });

  it('áp dụng quy tắc riêng theo thứ trong tuần', () => {
    assert.equal(price(at('2026-11-28', 16), at('2026-11-28', 18)).totalPrice, 900_000);
  });

  it('áp dụng quy tắc của từng ngày khi khoảng thời gian qua nửa đêm', () => {
    const quote = price(at('2026-11-27', 23), at('2026-11-28', 1));
    assert.equal(quote.totalPrice, 600_000);
    assert.deepEqual(quote.segments.map((segment) => segment.dayOfWeek), [5, 6]);
  });

  it('duyệt từng ngày trong khoảng nhiều ngày', () => {
    const quote = price(at('2026-11-25', 23), at('2026-11-27', 1));
    assert.deepEqual(quote.segments.map(({ date }) => date), [
      '2026-11-25', '2026-11-26', '2026-11-27',
    ]);
    assert.equal(quote.totalPrice, 7_800_000);
  });

  it('trả giá 0 cho khoảng rỗng hoặc ngược', () => {
    assert.equal(price(at('2026-11-25', 10), at('2026-11-25', 9)).totalPrice, 0);
    assert.deepEqual(price(at('2026-11-25', 10), at('2026-11-25', 10)), {
      totalPrice: 0,
      segments: [],
    });
  });

  it('gộp các đoạn giá liền kề có cùng tên và đơn giá', () => {
    const quote = price(at('2026-11-25', 8), at('2026-11-25', 10));
    assert.equal(quote.segments.length, 1);
    assert.equal(quote.segments[0].amount, 600_000);
  });

  it('bỏ qua rule không hoạt động hoặc ngoài ngày hiệu lực', () => {
    const inactive: PriceRuleLike[] = [{
      ...activeRule, status: 'INACTIVE', dayOfWeek: null, startMinute: 0,
      endMinute: 1440, pricePerHour: 10, name: 'inactive',
    }];
    assert.throws(() => calculatePrice(inactive, at('2026-11-25', 8), at('2026-11-25', 9)));
    const expired: PriceRuleLike[] = [{
      ...activeRule, dayOfWeek: null, startMinute: 0, endMinute: 1440,
      pricePerHour: 10, name: 'expired', effectiveTo: '2026-11-24',
    }];
    assert.throws(() => calculatePrice(expired, at('2026-11-25', 8), at('2026-11-25', 9)));
  });

  it('từ chối khoảng không có quy tắc giá', () => {
    assert.throws(() => calculatePrice([], at('2026-11-25', 10), at('2026-11-25', 11)));
  });
});

describe('findPriceRuleError', () => {
  it('chấp nhận các quy tắc hợp lệ với độ ưu tiên riêng', () => {
    assert.equal(findPriceRuleError(rules), null);
  });

  it('bắt lỗi khi quy tắc đồng độ ưu tiên bị chồng giờ', () => {
    const overlap = [
      ...rules,
      {
        ...activeRule,
        dayOfWeek: 3,
        startMinute: 20 * 60,
        endMinute: 22 * 60,
        pricePerHour: 1,
        name: 'Overlap',
        priority: 10,
      },
    ];
    assert.match(findPriceRuleError(overlap) ?? '', /chồng/);
  });

  it('yêu cầu giờ bắt đầu và kết thúc là bội số của 30 phút', () => {
    const invalid = [
      {
        ...activeRule,
        dayOfWeek: 3,
        startMinute: 1015,
        endMinute: 1260,
        pricePerHour: 1,
        name: 'Invalid',
      },
    ];
    assert.match(findPriceRuleError(invalid) ?? '', /30 phút/);
  });

  it('từ chối từng trường giờ không nguyên, âm, quá ngày và lệch 30 phút', () => {
    const invalidRanges = [
      { startMinute: 60.5, endMinute: 120 },
      { startMinute: 60, endMinute: 120.5 },
      { startMinute: -30, endMinute: 120 },
      { startMinute: 60, endMinute: 1470 },
      { startMinute: 61, endMinute: 120 },
      { startMinute: 60, endMinute: 121 },
    ];
    for (const [index, range] of invalidRanges.entries()) {
      assert.match(findPriceRuleError([{
        ...activeRule, ...range, dayOfWeek: null, pricePerHour: 1, name: `bad-${index}`,
      }]) ?? '', /30 phút/);
    }
  });

  it('từ chối end trước hoặc bằng start, giá âm và thứ ngoài miền', () => {
    const invalids: PriceRuleLike[] = [
      { ...activeRule, dayOfWeek: null, startMinute: 60, endMinute: 60, pricePerHour: 1, name: 'empty' },
      { ...activeRule, dayOfWeek: null, startMinute: 120, endMinute: 60, pricePerHour: 1, name: 'reverse' },
      { ...activeRule, dayOfWeek: null, startMinute: 0, endMinute: 60, pricePerHour: -1, name: 'negative' },
      { ...activeRule, dayOfWeek: 7, startMinute: 0, endMinute: 60, pricePerHour: 1, name: 'invalid-day' },
      { ...activeRule, dayOfWeek: -1, startMinute: 0, endMinute: 60, pricePerHour: 1, name: 'negative-day' },
    ];
    assert.match(findPriceRuleError([invalids[0]]) ?? '', /sau giờ bắt đầu/);
    assert.match(findPriceRuleError([invalids[1]]) ?? '', /sau giờ bắt đầu/);
    assert.match(findPriceRuleError([invalids[2]]) ?? '', /không được âm/);
    assert.match(findPriceRuleError([invalids[3]]) ?? '', /0–6/);
    assert.match(findPriceRuleError([invalids[4]]) ?? '', /0–6/);
  });

  it('không báo overlap khi rule khác priority, ngày hiệu lực hoặc giáp biên giờ', () => {
    const base: PriceRuleLike = {
      ...activeRule, dayOfWeek: 3, startMinute: 600, endMinute: 720,
      pricePerHour: 10, name: 'base', priority: 1,
      effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30',
    };
    const differentPriority = { ...base, startMinute: 630, endMinute: 750, priority: 2 };
    const disjointDate = { ...base, startMinute: 630, endMinute: 750, effectiveFrom: '2026-07-01', effectiveTo: '2026-12-31' };
    const overlappingDate = { ...base, startMinute: 630, endMinute: 750, effectiveFrom: '2026-06-01', effectiveTo: '2026-12-31' };
    const touchingTime = { ...base, startMinute: 720, endMinute: 780 };
    assert.equal(findPriceRuleError([base, differentPriority]), null);
    assert.equal(findPriceRuleError([base, disjointDate]), null);
    assert.match(findPriceRuleError([base, overlappingDate]) ?? '', /chồng/);
    assert.equal(findPriceRuleError([base, touchingTime]), null);
  });
});
