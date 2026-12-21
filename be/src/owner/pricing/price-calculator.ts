import { BadRequestException } from '@nestjs/common';
import {
  MINUTES_PER_DAY,
  addDays,
  dayOfWeekOf,
  toVnParts,
} from '../common/vn-time';

export interface PriceRuleLike {
  dayOfWeek: number | null;
  startMinute: number;
  endMinute: number;
  pricePerHour: number;
  name: string;
  priority: number;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

export type PriceRuleFormValue = Pick<
  PriceRuleLike,
  'dayOfWeek' | 'startMinute' | 'endMinute' | 'pricePerHour' | 'name' | 'priority' | 'effectiveFrom' | 'effectiveTo'
>;

export function validatePriceRuleForm(rules: readonly PriceRuleFormValue[]): string | null {
  return findPriceRuleError(rules.map((rule) => ({ ...rule, status: 'ACTIVE' })));
}

export interface PriceSegment {
  date: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  pricePerHour: number;
  name: string;
  amount: number;
}

export interface PriceQuote {
  totalPrice: number;
  segments: PriceSegment[];
  quoteVersion?: string;
}

export function calculatePrice(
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

  while (true) {
    const isLastDay = date === end.date;
    const toMinute = isLastDay ? end.minute : MINUTES_PER_DAY;
    if (toMinute > fromMinute) {
      segments.push(
        ...priceDay(date, dayOfWeekOf(date), fromMinute, toMinute, rules),
      );
    }
    if (isLastDay) break;
    date = addDays(date, 1);
    fromMinute = 0;
  }

  return {
    totalPrice: Math.round(segments.reduce((sum, segment) => sum + segment.amount, 0) * 100) / 100,
    segments,
  };
}

function priceDay(
  date: string,
  dayOfWeek: number,
  fromMinute: number,
  toMinute: number,
  rules: PriceRuleLike[],
): PriceSegment[] {
  const dayRules = rules.filter(
    (rule) =>
      rule.status === 'ACTIVE' &&
      (rule.dayOfWeek === null || rule.dayOfWeek === dayOfWeek) &&
      (!rule.effectiveFrom || rule.effectiveFrom <= date) &&
      (!rule.effectiveTo || rule.effectiveTo >= date),
  );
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
    const rule = dayRules
      .filter((candidate) => candidate.startMinute <= segStart && segEnd <= candidate.endMinute)
      .sort((a, b) => b.priority - a.priority || Number(b.dayOfWeek !== null) - Number(a.dayOfWeek !== null))[0];
    if (!rule) {
      throw new BadRequestException(
        `Chưa cấu hình giá sân cho ${date}, phút ${segStart}–${segEnd}`,
      );
    }
    const amount = (rule.pricePerHour * (segEnd - segStart)) / 60;
    const previous = result[result.length - 1];
    if (
      previous &&
      previous.endMinute === segStart &&
      previous.pricePerHour === rule.pricePerHour &&
      previous.name === rule.name
    ) {
      previous.endMinute = segEnd;
      previous.amount += amount;
      continue;
    }
    result.push({
      date,
      dayOfWeek,
      startMinute: segStart,
      endMinute: segEnd,
      pricePerHour: rule.pricePerHour,
      name: rule.name,
      amount,
    });
  }
  return result;
}

export function timeToMinute(time: Date): number {
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

export function timeRangeEndMinute(endTime: Date): number {
  const endMinute = timeToMinute(endTime);
  return endMinute === 0 ? MINUTES_PER_DAY : endMinute;
}

export function minuteToTime(minute: number): Date {
  const time = new Date(0);
  time.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return time;
}

export function findPriceRuleError(rules: PriceRuleLike[]): string | null {
  for (const rule of rules) {
    if (
      !Number.isInteger(rule.startMinute) ||
      !Number.isInteger(rule.endMinute) ||
      rule.startMinute < 0 ||
      rule.endMinute > MINUTES_PER_DAY ||
      rule.startMinute % 30 !== 0 ||
      rule.endMinute % 30 !== 0
    ) {
      return 'Giờ bắt đầu/kết thúc của khung giá phải là bội số của 30 phút';
    }
    if (rule.endMinute <= rule.startMinute) {
      return 'Giờ kết thúc khung giá phải sau giờ bắt đầu';
    }
    if (rule.pricePerHour < 0) return 'Giá theo giờ không được âm';
    if (rule.dayOfWeek !== null && (rule.dayOfWeek < 0 || rule.dayOfWeek > 6)) {
      return 'dayOfWeek phải nằm trong khoảng 0–6';
    }
  }
  for (let index = 0; index < rules.length; index += 1) {
    for (let nextIndex = index + 1; nextIndex < rules.length; nextIndex += 1) {
      const current = rules[index];
      const next = rules[nextIndex];
      const dateRangesOverlap =
        (!current.effectiveTo || !next.effectiveFrom || current.effectiveTo >= next.effectiveFrom) &&
        (!next.effectiveTo || !current.effectiveFrom || next.effectiveTo >= current.effectiveFrom);
      if (
        current.dayOfWeek === next.dayOfWeek &&
        current.priority === next.priority &&
        dateRangesOverlap &&
        current.startMinute < next.endMinute &&
        next.startMinute < current.endMinute
      ) {
        return 'Các khung giá cùng thứ và độ ưu tiên bị chồng giờ nhau';
      }
    }
  }
  return null;
}
