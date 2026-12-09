// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import { IsIn, IsOptional, IsUUID } from 'class-validator';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { DateRangeQueryDto } from '../common/query-date.dto';

// DTO RevenueQueryDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class RevenueQueryDto extends DateRangeQueryDto {
  /** day: mặc định tháng hiện tại; month: mặc định năm hiện tại. */
  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chỉ chấp nhận một giá trị nằm trong danh sách cấu hình cho phép.
  @IsIn(['day', 'month'])
  // Cách gộp báo cáo theo day hoặc month.
  groupBy?: 'day' | 'month';

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Kiểm tra chuỗi là UUID để dùng làm ID tài nguyên.
  @IsUUID()
  // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
  venueId?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Kiểm tra chuỗi là UUID để dùng làm ID tài nguyên.
  @IsUUID()
  // ID sân con cần truy vấn hoặc liên kết.
  fieldId?: string;
}
