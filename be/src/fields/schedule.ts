/**
 * Cấu hình khung giờ mặc định cho sân (giờ Việt Nam, UTC+7).
 * Khi mục 2 (giờ mở cửa theo cụm sân) được merge có thể thay bằng cấu hình của từng cụm sân.
 */
export const OPEN_MINUTE = 5 * 60; // 05:00
export const CLOSE_MINUTE = 23 * 60; // 23:00
export const SLOT_MINUTES = 60;
export const MAX_AVAILABILITY_DAYS = 14;

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export interface Slot {
  startTime: string;
  endTime: string;
  startAt: Date;
  endAt: Date;
}

export function minuteToTime(minute: number) {
  const hour = String(Math.floor(minute / 60)).padStart(2, '0');
  const rest = String(minute % 60).padStart(2, '0');
  return `${hour}:${rest}`;
}

/** Thời điểm UTC ứng với ngày (YYYY-MM-DD) và số phút từ 0h theo giờ Việt Nam */
export function vnDateTime(date: string, minute: number) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + minute * 60_000 - VN_OFFSET_MS);
}

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam của một thời điểm */
export function vnDateString(instant: Date) {
  return new Date(instant.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Số phút từ 0h theo giờ Việt Nam của một thời điểm */
export function vnMinuteOfDay(instant: Date) {
  const shifted = new Date(instant.getTime() + VN_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

export function addDays(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export function buildDaySlots(date: string): Slot[] {
  const slots: Slot[] = [];
  for (
    let minute = OPEN_MINUTE;
    minute + SLOT_MINUTES <= CLOSE_MINUTE;
    minute += SLOT_MINUTES
  ) {
    slots.push({
      startTime: minuteToTime(minute),
      endTime: minuteToTime(minute + SLOT_MINUTES),
      startAt: vnDateTime(date, minute),
      endAt: vnDateTime(date, minute + SLOT_MINUTES),
    });
  }
  return slots;
}
