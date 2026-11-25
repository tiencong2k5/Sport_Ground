import { DayType } from '../../generated/prisma/client';
import {
  MINUTES_PER_DAY,
  addDays,
  dayOfWeekOf,
  isWeekend,
  toVnParts,
} from '../common/vn-time';

export interface PriceRuleLike {
  dayType: DayType;
  startMinute: number;
  endMinute: number;
  pricePerHour: number;
  label: string | null;
}

export interface PriceSegment {
  date: string;
  dayType: DayType;
  startMinute: number;
  endMinute: number;
  pricePerHour: number;
  label: string | null;
  amount: number;
}

export interface PriceQuote {
  totalPrice: number;
  segments: PriceSegment[];
}

export function dayTypeOf(dayOfWeek: number): DayType {
  return isWeekend(dayOfWeek) ? DayType.WEEKEND : DayType.WEEKDAY;
}

/**
 * Tính tiền cho khoảng [startAt, endAt) theo bảng giá.
 * Khoảng được cắt theo ngày (giờ VN) rồi theo ranh giới các quy tắc giá;
 * đoạn nào không khớp quy tắc nào thì dùng giá mặc định của sân.
 */
export function calculatePrice(
  defaultPricePerHour: number,
  rules: PriceRuleLike[],
  startAt: Date,
  endAt: Date,
): PriceQuote {
  const segments: PriceSegment[] = [];
  if (endAt <= startAt) return { totalPrice: 0, segments };

  const start = toVnParts(startAt);
  const end = toVnParts(endAt);
  let date = start.date;
  let fromMinute = start.minute;

  // Duyệt qua từng ngày mà khoảng đặt đi qua.
  while (true) {
    const isLastDay = date === end.date;
    const toMinute = isLastDay ? end.minute : MINUTES_PER_DAY;
    if (toMinute > fromMinute) {
      segments.push(
        ...priceDay(date, dayTypeOf(dayOfWeekOf(date)), fromMinute, toMinute, defaultPricePerHour, rules),
      );
    }
    if (isLastDay) break;
    date = addDays(date, 1);
    fromMinute = 0;
  }

  const total = segments.reduce((sum, segment) => sum + segment.amount, 0);
  return { totalPrice: Math.round(total), segments };
}

function priceDay(
  date: string,
  dayType: DayType,
  fromMinute: number,
  toMinute: number,
  defaultPricePerHour: number,
  rules: PriceRuleLike[],
): PriceSegment[] {
  const dayRules = rules.filter((rule) => rule.dayType === dayType);
  const cuts = new Set<number>([fromMinute, toMinute]);
  for (const rule of dayRules) {
    if (rule.startMinute > fromMinute && rule.startMinute < toMinute) cuts.add(rule.startMinute);
    if (rule.endMinute > fromMinute && rule.endMinute < toMinute) cuts.add(rule.endMinute);
  }
  const points = [...cuts].sort((a, b) => a - b);

  const result: PriceSegment[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const segStart = points[index];
    const segEnd = points[index + 1];
    const rule = dayRules.find(
      (candidate) => candidate.startMinute <= segStart && segEnd <= candidate.endMinute,
    );
    const pricePerHour = rule?.pricePerHour ?? defaultPricePerHour;
    const amount = (pricePerHour * (segEnd - segStart)) / 60;

    // Gộp với đoạn trước nếu cùng mức giá để kết quả gọn hơn.
    const previous = result[result.length - 1];
    if (
      previous &&
      previous.endMinute === segStart &&
      previous.pricePerHour === pricePerHour &&
      previous.label === (rule?.label ?? null)
    ) {
      previous.endMinute = segEnd;
      previous.amount += amount;
      continue;
    }
    result.push({
      date,
      dayType,
      startMinute: segStart,
      endMinute: segEnd,
      pricePerHour,
      label: rule?.label ?? null,
      amount,
    });
  }
  return result;
}

/** Trả về thông báo lỗi đầu tiên, hoặc null nếu bảng giá hợp lệ. */
export function findPriceRuleError(rules: PriceRuleLike[]): string | null {
  for (const rule of rules) {
    if (rule.startMinute % 30 !== 0 || rule.endMinute % 30 !== 0) {
      return 'Giờ bắt đầu/kết thúc của khung giá phải là bội số của 30 phút';
    }
    if (rule.endMinute <= rule.startMinute) {
      return 'Giờ kết thúc khung giá phải sau giờ bắt đầu';
    }
  }
  for (const dayType of [DayType.WEEKDAY, DayType.WEEKEND]) {
    const sorted = rules
      .filter((rule) => rule.dayType === dayType)
      .sort((a, b) => a.startMinute - b.startMinute);
    for (let index = 1; index < sorted.length; index += 1) {
      if (sorted[index].startMinute < sorted[index - 1].endMinute) {
        const name = dayType === DayType.WEEKDAY ? 'ngày thường' : 'cuối tuần';
        return `Các khung giá ${name} bị chồng giờ nhau`;
      }
    }
  }
  return null;
}
