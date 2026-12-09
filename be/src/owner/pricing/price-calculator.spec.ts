// MỤC 2 - Các ca kiểm thử độc lập cho giờ Việt Nam, tính giá và kiểm tra quy tắc; không truy cập database.
// Nạp hàm đối chiếu kết quả kiểm thử ở chế độ so sánh chặt.
import * as assert from 'node:assert/strict';
// Nạp bộ chạy kiểm thử tích hợp sẵn của Node.js.
import { describe, it } from 'node:test';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import {
  dayOfWeekOf,
  isValidDateString,
  toVnParts,
  vnDateMinuteToInstant,
} from '../common/vn-time';
// Nạp {   calculatePrice,   findPriceRuleError,   PriceRuleLike, } từ ./price-calculator để dùng trong file này.
import {
  calculatePrice,
  findPriceRuleError,
  PriceRuleLike,
} from './price-calculator';

// Cấu hình nền cho fixture giá: ACTIVE, priority mặc định và không giới hạn ngày.
const activeRule = {
  // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
  priority: 0,
  // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
  status: 'ACTIVE',
  // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
  effectiveFrom: null,
  // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
  effectiveTo: null,
};
// Danh sách quy tắc giá được đọc, chuẩn hóa hoặc dùng làm dữ liệu kiểm thử.
const rules: PriceRuleLike[] = [
  {
    ...activeRule,
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: null,
    // Mốc bắt đầu tính bằng số phút từ 00:00.
    startMinute: 0,
    // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
    endMinute: 24 * 60,
    // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
    pricePerHour: 300_000,
    // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
    name: 'Base rate',
  },
  {
    ...activeRule,
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: 3,
    // Mốc bắt đầu tính bằng số phút từ 00:00.
    startMinute: 17 * 60,
    // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
    endMinute: 21 * 60,
    // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
    pricePerHour: 450_000,
    // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
    name: 'Giờ vàng',
    // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
    priority: 10,
  },
  {
    ...activeRule,
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: 6,
    // Mốc bắt đầu tính bằng số phút từ 00:00.
    startMinute: 6 * 60,
    // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
    endMinute: 17 * 60,
    // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
    pricePerHour: 400_000,
    // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
    name: 'Cuối tuần',
    // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
    priority: 10,
  },
  {
    ...activeRule,
    // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
    dayOfWeek: 6,
    // Mốc bắt đầu tính bằng số phút từ 00:00.
    startMinute: 17 * 60,
    // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
    endMinute: 23 * 60,
    // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
    pricePerHour: 500_000,
    // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
    name: 'Giờ vàng cuối tuần',
    // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
    priority: 10,
  },
];
// Hàm fixture tạo thời điểm UTC từ ngày và giờ Việt Nam, giúp các test không phụ thuộc múi giờ máy.
const at = (date: string, hour: number, minute = 0) =>
  vnDateMinuteToInstant(date, hour * 60 + minute);
// Hàm fixture gọi calculatePrice với cùng bộ quy tắc, tránh lặp dữ liệu trong từng test.
const price = (start: Date, end: Date) => calculatePrice(rules, start, end);

// Gom các ca kiểm thử cùng chức năng để kết quả chạy test dễ theo dõi.
describe('vn-time', () => {
  // Ca kiểm thử: chuyển đổi giờ VN và UTC.
  it('chuyển đổi giờ VN và UTC', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(dayOfWeekOf('2026-11-25'), 3);
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(at('2026-11-25', 18).toISOString(), '2026-11-25T11:00:00.000Z');
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.deepEqual(toVnParts(new Date('2026-11-25T17:30:00Z')), {
      // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
      date: '2026-11-26',
      // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
      dayOfWeek: 4,
      minute: 30,
    });
  });

  // Ca kiểm thử: chỉ chấp nhận ngày lịch hợp lệ.
  it('chỉ chấp nhận ngày lịch hợp lệ', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(isValidDateString('2026-02-28'), true);
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(isValidDateString('2026-02-30'), false);
  });
});

// Gom các ca kiểm thử cùng chức năng để kết quả chạy test dễ theo dõi.
describe('calculatePrice', () => {
  // Ca kiểm thử: dùng giá ngày thường khi không có quy tắc ưu tiên.
  it('dùng giá ngày thường khi không có quy tắc ưu tiên', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(price(at('2026-11-25', 8), at('2026-11-25', 10)).totalPrice, 600_000);
  });

  // Ca kiểm thử: chia khoảng thời gian khi thay đổi quy tắc giá.
  it('chia khoảng thời gian khi thay đổi quy tắc giá', () => {
    // Báo giá gồm tổng tiền và các đoạn, dùng đối chiếu kỳ vọng trong ca kiểm thử.
    const quote = price(at('2026-11-25', 16), at('2026-11-25', 18));
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(quote.totalPrice, 750_000);
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.deepEqual(quote.segments.map((segment) => segment.pricePerHour), [300_000, 450_000]);
  });

  // Ca kiểm thử: tính theo phút thay vì làm tròn theo giờ.
  it('tính theo phút thay vì làm tròn theo giờ', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(price(at('2026-11-25', 17), at('2026-11-25', 17, 30)).totalPrice, 225_000);
  });

  // Ca kiểm thử: áp dụng quy tắc riêng theo thứ trong tuần.
  it('áp dụng quy tắc riêng theo thứ trong tuần', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(price(at('2026-11-28', 16), at('2026-11-28', 18)).totalPrice, 900_000);
  });

  // Ca kiểm thử: áp dụng quy tắc của từng ngày khi khoảng thời gian qua nửa đêm.
  it('áp dụng quy tắc của từng ngày khi khoảng thời gian qua nửa đêm', () => {
    // Báo giá gồm tổng tiền và các đoạn, dùng đối chiếu kỳ vọng trong ca kiểm thử.
    const quote = price(at('2026-11-27', 23), at('2026-11-28', 1));
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(quote.totalPrice, 600_000);
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.deepEqual(quote.segments.map((segment) => segment.dayOfWeek), [5, 6]);
  });

  // Ca kiểm thử: trả giá 0 cho khoảng rỗng hoặc ngược.
  it('trả giá 0 cho khoảng rỗng hoặc ngược', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(price(at('2026-11-25', 10), at('2026-11-25', 9)).totalPrice, 0);
  });

  // Ca kiểm thử: từ chối khoảng không có quy tắc giá.
  it('từ chối khoảng không có quy tắc giá', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.throws(() => calculatePrice([], at('2026-11-25', 10), at('2026-11-25', 11)));
  });
});

// Gom các ca kiểm thử cùng chức năng để kết quả chạy test dễ theo dõi.
describe('findPriceRuleError', () => {
  // Ca kiểm thử: chấp nhận các quy tắc hợp lệ với độ ưu tiên riêng.
  it('chấp nhận các quy tắc hợp lệ với độ ưu tiên riêng', () => {
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.equal(findPriceRuleError(rules), null);
  });

  // Ca kiểm thử: bắt lỗi khi quy tắc đồng độ ưu tiên bị chồng giờ.
  it('bắt lỗi khi quy tắc đồng độ ưu tiên bị chồng giờ', () => {
    // Fixture cố ý chồng quy tắc để kiểm tra thông báo lỗi.
    const overlap = [
      ...rules,
      {
        ...activeRule,
        // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
        dayOfWeek: 3,
        // Mốc bắt đầu tính bằng số phút từ 00:00.
        startMinute: 20 * 60,
        // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
        endMinute: 22 * 60,
        // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
        pricePerHour: 1,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: 'Overlap',
        // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
        priority: 10,
      },
    ];
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.match(findPriceRuleError(overlap) ?? '', /chồng/);
  });

  // Ca kiểm thử: yêu cầu giờ bắt đầu và kết thúc là bội số của 30 phút.
  it('yêu cầu giờ bắt đầu và kết thúc là bội số của 30 phút', () => {
    // Fixture cố ý dùng mốc giờ sai để kiểm tra validation.
    const invalid = [
      {
        ...activeRule,
        // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
        dayOfWeek: 3,
        // Mốc bắt đầu tính bằng số phút từ 00:00.
        startMinute: 1015,
        // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
        endMinute: 1260,
        // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
        pricePerHour: 1,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: 'Invalid',
      },
    ];
    // Đối chiếu kết quả thực tế với giá trị/kiểu lỗi mong đợi của ca kiểm thử này.
    assert.match(findPriceRuleError(invalid) ?? '', /30 phút/);
  });
});
