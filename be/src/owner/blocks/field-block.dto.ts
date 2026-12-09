// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator chuyển đổi/chuẩn hóa dữ liệu trước validation.
import { Transform } from 'class-transformer';
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

// DTO CreateFieldBlockDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class CreateFieldBlockDto {
  // Kiểm tra chuỗi ngày/thời gian ISO trước khi chuyển sang Date ở service.
  @IsDateString()
  // Thời điểm bắt đầu của khoảng thời gian.
  startAt: string;

  // Kiểm tra chuỗi ngày/thời gian ISO trước khi chuyển sang Date ở service.
  @IsDateString()
  // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
  endAt: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối đa theo MaxLength(255).
  @MaxLength(255)
  // Lý do bảo trì hoặc chuyển trạng thái do người dùng cung cấp.
  reason?: string;

  /**
   * Nếu có đơn đang chờ/đã xác nhận trùng giờ bảo trì:
   * false (mặc định) → trả 409 kèm danh sách đơn; true → tự từ chối các đơn đó.
   */
  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Yêu cầu boolean true/false, không phải chuỗi "true"/"false".
  @IsBoolean()
  rejectConflicting?: boolean;
}
