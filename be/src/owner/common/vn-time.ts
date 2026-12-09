// MỤC 2 - Tính ngày, thứ và số phút theo giờ Việt Nam UTC+7, không phụ thuộc múi giờ của máy chủ.
/**
 * Tiện ích thời gian theo giờ Việt Nam (UTC+7, không có giờ mùa hè).
 * Giờ mở cửa, khung giá được lưu bằng "số phút từ 0h" theo giờ VN;
 * thời điểm đặt sân lưu trong DB dạng timestamptz (UTC).
 */
// Độ lệch giờ Việt Nam so với UTC: 7 giờ tương đương 420 phút.
export const VN_OFFSET_MINUTES = 7 * 60;
// Số phút trong một ngày: 24 nhân 60.
export const MINUTES_PER_DAY = 24 * 60;
// Số mili giây trong một phút.
const MS_PER_MINUTE = 60_000;
// Số mili giây trong một ngày.
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

// Mô tả cấu trúc VnDateParts để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface VnDateParts {
  /** YYYY-MM-DD theo giờ VN */
  // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
  date: string;
  /** 0 = Chủ nhật ... 6 = Thứ bảy */
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek: number;
  /** Số phút từ 0h theo giờ VN */
  minute: number;
}

// Cộng độ lệch UTC+7 rồi dùng các hàm UTC để lấy ngày, thứ và phút theo Việt Nam.
export function toVnParts(instant: Date): VnDateParts {
  // Dịch mốc UTC thêm bảy giờ rồi đọc bằng các hàm UTC để tránh phụ thuộc múi giờ máy.
  const shifted = new Date(instant.getTime() + VN_OFFSET_MINUTES * MS_PER_MINUTE);
  // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
  return {
    // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
    date: shifted.toISOString().slice(0, 10),
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: shifted.getUTCDay(),
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** Thời điểm UTC tương ứng với `date` (YYYY-MM-DD, giờ VN) + `minute` phút. */
// Đổi ngày Việt Nam và số phút thành mốc UTC bằng cách trừ bảy giờ.
export function vnDateMinuteToInstant(date: string, minute: number): Date {
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  const [year, month, day] = date.split('-').map(Number);
  return new Date(
    Date.UTC(year, month - 1, day) +
      (minute - VN_OFFSET_MINUTES) * MS_PER_MINUTE,
  );
}

// Tính thứ từ ngày YYYY-MM-DD bằng UTC để không bị lệch theo múi giờ máy.
export function dayOfWeekOf(date: string): number {
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

// Cộng số ngày vào một ngày lịch; Date tự xử lý chuyển tháng/năm.
export function addDays(date: string, days: number): string {
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

// Nhận diện Chủ nhật (0) và thứ Bảy (6).
export function isWeekend(dayOfWeek: number): boolean {
  return dayOfWeek === 0 || dayOfWeek === 6;
}

// Kiểm tra đúng định dạng và đối chiếu lại ngày/tháng/năm, tránh chấp nhận ngày không tồn tại.
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

// Đổi số phút thành chuỗi HH:mm; padStart thêm số 0 ở đầu nếu cần.
export function formatMinute(minute: number): string {
  // Giờ hoạt động đọc từ database hoặc cấu hình của thứ đang xét.
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
