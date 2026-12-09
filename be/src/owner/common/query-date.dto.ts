// MỤC 2 - Khai báo bộ lọc ngày dùng chung; regex kiểm tra định dạng, service cần kiểm tra ngày thực tế khi có yêu cầu.
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import { IsOptional, Matches } from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Khoảng ngày theo giờ VN, dạng YYYY-MM-DD, `to` tính cả ngày cuối. */
// DTO DateRangeQueryDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class DateRangeQueryDto {
  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(DATE_PATTERN, { message: 'from phải có dạng YYYY-MM-DD' })
  // Ngày bắt đầu của bộ lọc; thường lấy từ 00:00 giờ Việt Nam.
  from?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(DATE_PATTERN, { message: 'to phải có dạng YYYY-MM-DD' })
  // Ngày cuối bộ lọc; truy vấn dùng 00:00 ngày kế để bao trọn ngày cuối.
  to?: string;
}
