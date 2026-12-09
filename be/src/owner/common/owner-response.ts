// MỤC 2 - Chuyển dữ liệu quan hệ/Decimal/thời gian từ schema mới sang cấu trúc API mà cổng chủ sân sử dụng.
// Nạp các kiểu/enum sinh từ schema Prisma.
import { Prisma, PricingRule } from '../../generated/prisma/client';
// Nạp { timeToMinute } từ ../pricing/price-calculator để dùng trong file này.
import { timeToMinute } from '../pricing/price-calculator';

// Cấu hình Prisma lấy sân kèm cụm, môn thể thao, giờ hoạt động và quy tắc giá.
export const ownerFieldInclude = {
  // Quan hệ tới cụm sân để kiểm tra chủ sở hữu hoặc đọc thông tin địa điểm.
  complex: true,
  // Môn thể thao; dữ liệu quan hệ được đổi về tên khi trả API.
  sportType: true,
  // Các bản ghi giờ hoạt động theo từng ngày của sân con.
  operatingHours: { orderBy: { dayOfWeek: 'asc' as const } },
  // Các quy tắc giá của sân con.
  pricingRules: { orderBy: [{ dayOfWeek: 'asc' as const }, { startTime: 'asc' as const }] },
} satisfies Prisma.SportFieldInclude;

// Suy ra kiểu bản ghi Prisma kèm đúng các quan hệ đã include, tránh tự khai báo sai cấu trúc.
export type OwnerFieldRecord = Prisma.SportFieldGetPayload<{
  // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
  include: typeof ownerFieldInclude;
}>;

// Đổi Date và Decimal của Prisma thành giờ dạng chuỗi, ngày hiệu lực và số tiền cho API.
export function toPriceRule(rule: PricingRule) {
  // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
  return {
    // Mã định danh của bản ghi.
    id: rule.id,
    // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
    name: rule.name,
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: rule.dayOfWeek,
    // Giờ bắt đầu của quy tắc giá, lưu trong cột TIME.
    startTime: formatTime(rule.startTime),
    // Giờ kết thúc quy tắc; bộ tính giá quy ước 00:00 kết thúc là 24:00.
    endTime: formatTime(rule.endTime),
    // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
    pricePerHour: Number(rule.pricePerHour),
    // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
    effectiveFrom: rule.effectiveFrom?.toISOString().slice(0, 10) ?? null,
    // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
    effectiveTo: rule.effectiveTo?.toISOString().slice(0, 10) ?? null,
    // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
    priority: rule.priority,
    // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
    status: rule.status,
  };
}

// Tạo dữ liệu sân cho cổng chủ: giá Base rate hoặc giá ACTIVE nhỏ nhất, loại thể thao dạng tên và venueId.
export function toOwnerField(field: OwnerFieldRecord) {
  // Tìm Base rate để suy ra giá mặc định trả về client.
  const defaultRule = field.pricingRules.find(
    (rule) => rule.name === 'Base rate' && rule.dayOfWeek === null,
  );
  // Danh sách đơn giá của các quy tắc ACTIVE, dùng lấy mức nhỏ nhất khi thiếu Base rate.
  const prices = field.pricingRules
    .filter((rule) => rule.status === 'ACTIVE')
    .map((rule) => Number(rule.pricePerHour));
  // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
  return {
    // Mã định danh của bản ghi.
    id: field.id,
    // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
    name: field.name,
    // Trả tên môn thể thao thay cho nguyên object quan hệ SportType.
    sportType: field.sportType.name,
    // Mô tả bổ sung của bản ghi.
    description: field.description,
    // Giá API ưu tiên Base rate; thiếu thì lấy giá ACTIVE nhỏ nhất, không có giá nào thì trả 0.
    pricePerHour: defaultRule
      ? Number(defaultRule.pricePerHour)
      : prices.length
        ? Math.min(...prices)
        : 0,
    // Lấy độ dài khung từ bản ghi giờ hoạt động đầu tiên; thiếu thì dùng 60 phút.
    slotDuration: field.operatingHours[0]?.slotDuration ?? 60,
    // Cờ hoạt động của sân; false vẫn giữ bản ghi và lịch sử.
    isActive: field.isActive,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    venueId: field.complexId,
    // Danh sách quy tắc giá đã chuẩn hóa cho cổng chủ sân.
    priceRules: field.pricingRules.map(toPriceRule),
  };
}

// Đổi giờ TIME thành số phút; riêng giờ đóng 00:00 được hiểu là 24:00.
export function toOperatingHours(
  // Danh sách giờ đã đổi về dạng số phút cho API.
  hours: OwnerFieldRecord['operatingHours'],
) {
  return hours.map((hour) => ({
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: hour.dayOfWeek,
    // Giờ mở cửa tính bằng phút theo Việt Nam.
    openMinute: timeToMinute(hour.openTime),
    // Giờ đóng cửa tính bằng phút theo Việt Nam.
    closeMinute: hour.closeTime.getUTCHours() === 0 && hour.closeTime.getUTCMinutes() === 0
      ? 24 * 60
      : timeToMinute(hour.closeTime),
    // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
    isClosed: hour.isClosed,
    // Độ dài một ô lịch, tính bằng phút, lưu theo bản ghi OperatingHour.
    slotDuration: hour.slotDuration,
  }));
}

// Lấy giờ/phút UTC của cột TIME và ghép thành chuỗi HH:mm cho API.
function formatTime(time: Date) {
  return `${String(time.getUTCHours()).padStart(2, '0')}:${String(time.getUTCMinutes()).padStart(2, '0')}`;
}
