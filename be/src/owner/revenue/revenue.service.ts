// MỤC 2 - Tổng hợp giá trị đơn CONFIRMED theo ngày chơi giờ Việt Nam; đây chưa phải số tiền thanh toán thực tế.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import { BadRequestException, Injectable } from '@nestjs/common';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { BookingStatus, Prisma } from '../../generated/prisma/client';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import { addDays, isValidDateString, toVnParts, vnDateMinuteToInstant } from '../common/vn-time';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { RevenueQueryDto } from './revenue.dto';

// Mô tả cấu trúc PeriodRow để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface PeriodRow {
  // Khóa kỳ thống kê dạng YYYY-MM-DD hoặc YYYY-MM.
  period: string;
  // Tổng giá trị các đơn CONFIRMED trong nhóm thống kê.
  revenue: number;
  // Số lượng đơn hoặc danh sách đơn tùy cấu trúc phản hồi.
  bookings: number;
}

// Mô tả cấu trúc FieldRow để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface FieldRow {
  // ID sân con cần truy vấn hoặc liên kết.
  fieldId: string;
  // Tên sân trong báo cáo.
  fieldName: string;
  // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
  venueId: string;
  // Tên cụm sân trong báo cáo.
  venueName: string;
  // Tổng giá trị các đơn CONFIRMED trong nhóm thống kê.
  revenue: number;
  // Số lượng đơn hoặc danh sách đơn tùy cấu trúc phản hồi.
  bookings: number;
}

// Giới hạn số kỳ ngày của một báo cáo.
const MAX_DAYS = 366;
// Giới hạn số kỳ tháng của một báo cáo.
const MAX_MONTHS = 36;

/**
 * Doanh thu = tổng `totalPrice` của các đơn đã xác nhận, tính theo ngày chơi
 * (startAt, giờ VN). Đơn chờ duyệt / bị từ chối / đã hủy không được tính.
 */
// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class RevenueService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly prisma: PrismaService) {}

  // Xác định khoảng ngày, chỉ lấy đơn CONFIRMED thuộc chủ và tổng hợp theo ngày/tháng lẫn theo sân.
  async getRevenue(ownerId: string, query: RevenueQueryDto) {
    // Chọn nhóm báo cáo theo ngày hoặc tháng; mặc định day.
    const groupBy = query.groupBy ?? 'day';
    // Ngày hiện tại theo giờ Việt Nam.
    const today = toVnParts(new Date()).date;
    // Ngày đầu bộ lọc; nếu thiếu thì dùng đầu tháng hoặc đầu năm theo kiểu báo cáo.
    const from =
      query.from ?? (groupBy === 'day' ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`);
    // Ngày cuối bộ lọc; nếu thiếu thì dùng cuối tháng hoặc cuối năm.
    const to = query.to ?? (groupBy === 'day' ? endOfMonth(today) : `${today.slice(0, 4)}-12-31`);
    // Kiểm tra ngày tồn tại và thứ tự khoảng ngày trước khi truy vấn hoặc sinh lịch.
    if (!isValidDateString(from) || !isValidDateString(to) || to < from) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Khoảng ngày không hợp lệ');
    }

    // Danh sách đầy đủ các kỳ ngày/tháng, kể cả kỳ không có đơn.
    const periods = groupBy === 'day' ? listDays(from, to) : listMonths(from, to);
    // Báo lỗi khi số kỳ thống kê ngày vượt mức cho phép.
    if (groupBy === 'day' && periods.length > MAX_DAYS) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(`Thống kê theo ngày tối đa ${MAX_DAYS} ngày`);
    }
    // Báo lỗi khi số kỳ thống kê tháng vượt mức cho phép.
    if (groupBy === 'month' && periods.length > MAX_MONTHS) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(`Thống kê theo tháng tối đa ${MAX_MONTHS} tháng`);
    }

    // Mốc 00:00 của ngày bắt đầu theo giờ Việt Nam, chuyển sang UTC.
    const rangeStart = vnDateMinuteToInstant(from, 0);
    // Mốc 00:00 của ngày sau ngày cuối, dùng điều kiện nhỏ hơn để bao trọn ngày cuối.
    const rangeEnd = vnDateMinuteToInstant(addDays(to, 1), 0);
    // SQL lọc đúng chủ, trạng thái CONFIRMED và ngày chơi; Prisma.sql giữ tham số tách khỏi câu SQL.
    const filters = Prisma.sql`
      c."ownerId" = ${ownerId}::uuid
      AND b."status" = ${BookingStatus.CONFIRMED}::"BookingStatus"
      AND b."startAt" >= ${rangeStart}
      AND b."startAt" < ${rangeEnd}
      ${query.venueId ? Prisma.sql`AND c."id" = ${query.venueId}::uuid` : Prisma.empty}
      ${query.fieldId ? Prisma.sql`AND f."id" = ${query.fieldId}::uuid` : Prisma.empty}
    `;
    // Định dạng khóa kỳ SQL: YYYY-MM-DD cho ngày hoặc YYYY-MM cho tháng.
    const format = groupBy === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';

    // Khởi chạy đồng thời các truy vấn độc lập rồi chờ toàn bộ; thứ tự kết quả ứng với thứ tự truyền vào.
    const [periodRows, fieldRows] = await Promise.all([
      // SQL báo cáo theo kỳ: nối Booking -> SportField -> CourtComplex, lọc đúng chủ/đơn CONFIRMED; đổi startAt sang giờ Việt Nam, SUM tiền và COUNT đơn rồi GROUP BY ngày/tháng. Prisma gắn giá trị bằng tham số.
      this.prisma.$queryRaw<PeriodRow[]>`
        SELECT to_char(b."startAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', ${format}) AS period,
               COALESCE(SUM(b."totalPrice"), 0)::float8 AS revenue,
               COUNT(*)::int AS bookings
        FROM "Booking" b
        JOIN "SportField" f ON f."id" = b."fieldId"
        JOIN "CourtComplex" c ON c."id" = f."complexId"
        WHERE ${filters}
        GROUP BY period
        ORDER BY period`,
      // SQL báo cáo theo sân: cùng bộ lọc quyền/thời gian; SUM tổng giá trị và COUNT đơn cho từng sân/cụm, xếp doanh thu giảm dần. Không chèn comment vào trong chuỗi SQL để giữ nguyên truy vấn.
      this.prisma.$queryRaw<FieldRow[]>`
        SELECT f."id" AS "fieldId", f."name" AS "fieldName",
               c."id" AS "venueId", c."name" AS "venueName",
               COALESCE(SUM(b."totalPrice"), 0)::float8 AS revenue,
               COUNT(*)::int AS bookings
        FROM "Booking" b
        JOIN "SportField" f ON f."id" = b."fieldId"
        JOIN "CourtComplex" c ON c."id" = f."complexId"
        WHERE ${filters}
        GROUP BY f."id", f."name", c."id", c."name"
        ORDER BY revenue DESC`,
    ]);

    // Điền 0 cho các ngày/tháng không có đơn để biểu đồ liền mạch.
    // Map tra cứu nhanh số liệu đã tổng hợp theo khóa kỳ.
    const byPeriod = new Map(periodRows.map((row) => [row.period, row]));
    // Ghép tất cả kỳ với kết quả SQL, điền 0 cho kỳ không có đơn.
    const series = periods.map((period) => ({
      // Khóa kỳ thống kê dạng YYYY-MM-DD hoặc YYYY-MM.
      period,
      // Tổng giá trị các đơn CONFIRMED trong nhóm thống kê.
      revenue: byPeriod.get(period)?.revenue ?? 0,
      // Số lượng đơn hoặc danh sách đơn tùy cấu trúc phản hồi.
      bookings: byPeriod.get(period)?.bookings ?? 0,
    }));

    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Cách gộp báo cáo theo day hoặc month.
      groupBy,
      // Ngày bắt đầu của bộ lọc; thường lấy từ 00:00 giờ Việt Nam.
      from,
      // Ngày cuối bộ lọc; truy vấn dùng 00:00 ngày kế để bao trọn ngày cuối.
      to,
      // Cộng doanh thu của các kỳ trong báo cáo.
      totalRevenue: series.reduce((sum, row) => sum + row.revenue, 0),
      // Cộng số đơn của các kỳ trong báo cáo.
      totalBookings: series.reduce((sum, row) => sum + row.bookings, 0),
      // Chuỗi thống kê có cả kỳ không có đơn, được điền số 0.
      series,
      // Bảng tổng hợp doanh thu và số đơn theo từng sân.
      byField: fieldRows,
    };
  }

  /** Số liệu nhanh cho trang tổng quan của chủ sân. */
  // Tải đồng thời doanh thu hôm nay/tháng, số đơn chờ còn hạn và số cụm/sân đang hoạt động.
  async getOverview(ownerId: string) {
    // Ngày hiện tại theo giờ Việt Nam.
    const today = toVnParts(new Date()).date;
    // Khởi chạy đồng thời các truy vấn độc lập rồi chờ toàn bộ; thứ tự kết quả ứng với thứ tự truyền vào.
    const [todayStats, monthStats, pending, venues, fields] = await Promise.all([
      this.getRevenue(ownerId, { groupBy: 'day', from: today, to: today }),
      this.getRevenue(ownerId, { groupBy: 'day' }),
      this.prisma.booking.count({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: BookingStatus.PENDING,
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: new Date() },
          field: { complex: { ownerId } },
        },
      }),
      this.prisma.courtComplex.count({ where: { ownerId, status: 'ACTIVE' } }),
      this.prisma.sportField.count({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { isActive: true, complex: { ownerId, status: 'ACTIVE' } },
      }),
    ]);
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Số liệu ngày hiện tại theo giờ Việt Nam.
      today: { revenue: todayStats.totalRevenue, bookings: todayStats.totalBookings },
      // Số liệu tháng hiện tại.
      month: { revenue: monthStats.totalRevenue, bookings: monthStats.totalBookings },
      // Số đơn PENDING chưa qua giờ kết thúc.
      pendingBookings: pending,
      // Số cụm sân ACTIVE thuộc chủ đăng nhập.
      activeVenues: venues,
      // Số sân hoạt động trong các cụm ACTIVE của chủ đăng nhập.
      activeFields: fields,
    };
  }
}

// Dùng ngày 0 của tháng kế tiếp để xác định ngày cuối tháng hiện tại.
function endOfMonth(date: string): string {
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  const [year, month] = date.split('-').map(Number);
  // Ngày cuối tháng tính bằng ngày 0 của tháng kế tiếp.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${date.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
}

// Liệt kê từng ngày từ from đến to, giữ thêm phần tử vượt ngưỡng để bước kiểm tra có thể báo lỗi.
function listDays(from: string, to: string): string[] {
  // Mảng hoặc kết quả tích lũy của hàm hiện tại.
  const result: string[] = [];
  // Duyệt từng ngày và tính cả ngày cuối; giới hạn số phần tử để tránh vòng lặp quá lớn.
  for (let date = from; date <= to && result.length <= MAX_DAYS; date = addDays(date, 1)) {
    // Thêm phần tử vừa xử lý vào danh sách kết quả, giữ nguyên thứ tự duyệt.
    result.push(date);
  }
  // Trả danh sách kết quả đã tích lũy sau khi xử lý xong vòng lặp.
  return result;
}

// Liệt kê các tháng trong khoảng; khi tháng vượt 12 thì chuyển sang tháng 1 của năm sau.
function listMonths(from: string, to: string): string[] {
  // Mảng hoặc kết quả tích lũy của hàm hiện tại.
  const result: string[] = [];
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  let [year, month] = from.split('-').map(Number);
  // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
  const [toYear, toMonth] = to.split('-').map(Number);
  // Liệt kê tháng theo thứ tự cho tới kỳ cuối hoặc vượt ngưỡng để báo lỗi.
  while ((year < toYear || (year === toYear && month <= toMonth)) && result.length <= MAX_MONTHS) {
    // Thêm phần tử vừa xử lý vào danh sách kết quả, giữ nguyên thứ tự duyệt.
    result.push(`${year}-${String(month).padStart(2, '0')}`);
    // Chuyển sang tháng kế tiếp trong chuỗi kỳ thống kê.
    month += 1;
    // Vượt tháng 12 thì cuộn về tháng 1 và tăng năm.
    if (month > 12) {
      month = 1;
      // Tăng năm sau khi đã đi hết tháng 12.
      year += 1;
    }
  }
  // Trả danh sách kết quả đã tích lũy sau khi xử lý xong vòng lặp.
  return result;
}
