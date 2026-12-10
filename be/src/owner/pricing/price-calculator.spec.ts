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
  validatePriceRuleForm,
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

  it('trả giá 0 cho khoảng rỗng hoặc ngược', () => {
    assert.equal(price(at('2026-11-25', 10), at('2026-11-25', 9)).totalPrice, 0);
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
});

describe('validatePriceRuleForm', () => {
  it('accepts a half-hour rule and rejects end-before-start', () => {
    assert.equal(validatePriceRuleForm([{
      name: 'Golden hour', dayOfWeek: null, startMinute: 17 * 60, endMinute: 19 * 60,
      pricePerHour: 250_000, priority: 1, effectiveFrom: null, effectiveTo: null,
    }]), null);
    assert.match(validatePriceRuleForm([{
      name: 'Invalid', dayOfWeek: null, startMinute: 19 * 60, endMinute: 17 * 60,
      pricePerHour: 250_000, priority: 1, effectiveFrom: null, effectiveTo: null,
    }]) ?? '', /sau/);
  });
});
