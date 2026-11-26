import { BadRequestException } from '@nestjs/common';

const VN_OFFSET = '+07:00';

export interface TimeRange {
  startAt: Date;
  endAt: Date;
}

/**
 * Chuyển ngày + giờ (theo giờ Việt Nam) thành khoảng thời gian UTC.
 * Trả về undefined nếu người dùng không lọc theo thời gian.
 */
export function toTimeRange(
  date?: string,
  startTime?: string,
  endTime?: string,
  now = new Date(),
): TimeRange | undefined {
  if (!date || !startTime || !endTime) return undefined;

  const startAt = new Date(`${date}T${startTime}:00${VN_OFFSET}`);
  const endAt = new Date(`${date}T${endTime}:00${VN_OFFSET}`);

  if (
    !isCalendarDate(date) ||
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime())
  ) {
    throw new BadRequestException('Invalid date or time');
  }
  if (endAt <= startAt) {
    throw new BadRequestException('endTime must be later than startTime');
  }
  if (endAt <= now) {
    throw new BadRequestException('The selected time is in the past');
  }

  return { startAt, endAt };
}

/** Loại các ngày không tồn tại như 2026-02-31 (Date tự cộng dồn sang tháng sau) */
function isCalendarDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}
