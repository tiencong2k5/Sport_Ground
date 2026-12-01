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

/** Số khung giờ tối đa trong một lần đặt */
export const MAX_SLOTS_PER_BOOKING = 4;

/**
 * Kiểm tra khoảng thời gian đặt có khớp lưới khung giờ: bắt đầu/kết thúc đúng mốc slot,
 * nằm trong giờ mở cửa và trong cùng một ngày. Trả về thông báo lỗi hoặc null.
 */
export function validateSlotRange(startAt: Date, endAt: Date): string | null {
  if (endAt <= startAt) return 'endAt must be later than startAt';
  if (vnDateString(startAt) !== vnDateString(new Date(endAt.getTime() - 1))) {
    return 'A booking must start and end on the same day';
  }
  const startMinute = vnMinuteOfDay(startAt);
  const endMinute = startMinute + (endAt.getTime() - startAt.getTime()) / 60_000;
  if (startMinute < OPEN_MINUTE || endMinute > CLOSE_MINUTE) {
    return `Bookings must be between ${minuteToTime(OPEN_MINUTE)} and ${minuteToTime(CLOSE_MINUTE)}`;
  }
  if (
    startAt.getUTCSeconds() !== 0 ||
    startAt.getUTCMilliseconds() !== 0 ||
    (startMinute - OPEN_MINUTE) % SLOT_MINUTES !== 0 ||
    (endMinute - startMinute) % SLOT_MINUTES !== 0
  ) {
    return `Bookings must follow ${SLOT_MINUTES}-minute slots`;
  }
  if (endMinute - startMinute > MAX_SLOTS_PER_BOOKING * SLOT_MINUTES) {
    return `A booking can include at most ${MAX_SLOTS_PER_BOOKING} consecutive slots`;
  }
  return null;
}
