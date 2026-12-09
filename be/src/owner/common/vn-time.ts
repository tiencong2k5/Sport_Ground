/**
 * Tiện ích thời gian theo giờ Việt Nam (UTC+7, không có giờ mùa hè).
 * Giờ mở cửa, khung giá được lưu bằng "số phút từ 0h" theo giờ VN;
 * thời điểm đặt sân lưu trong DB dạng timestamptz (UTC).
 */
export const VN_OFFSET_MINUTES = 7 * 60;
export const MINUTES_PER_DAY = 24 * 60;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

export interface VnDateParts {
  /** YYYY-MM-DD theo giờ VN */
  date: string;
  /** 0 = Chủ nhật ... 6 = Thứ bảy */
  dayOfWeek: number;
  /** Số phút từ 0h theo giờ VN */
  minute: number;
}

export function toVnParts(instant: Date): VnDateParts {
  const shifted = new Date(instant.getTime() + VN_OFFSET_MINUTES * MS_PER_MINUTE);
  return {
    date: shifted.toISOString().slice(0, 10),
    dayOfWeek: shifted.getUTCDay(),
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** Thời điểm UTC tương ứng với `date` (YYYY-MM-DD, giờ VN) + `minute` phút. */
export function vnDateMinuteToInstant(date: string, minute: number): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(
    Date.UTC(year, month - 1, day) +
      (minute - VN_OFFSET_MINUTES) * MS_PER_MINUTE,
  );
}

export function dayOfWeekOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

export function isWeekend(dayOfWeek: number): boolean {
  return dayOfWeek === 0 || dayOfWeek === 6;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function formatMinute(minute: number): string {
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
