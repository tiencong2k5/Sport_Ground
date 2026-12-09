// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator chuyển đổi/chuẩn hóa dữ liệu trước validation.
import { Transform, Type } from 'class-transformer';
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { BookingStatus } from '../../generated/prisma/client';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { DateRangeQueryDto } from '../common/query-date.dto';

// DTO OwnerBookingQueryDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class OwnerBookingQueryDto extends DateRangeQueryDto {
  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Giá trị chỉ được thuộc các trạng thái enum đã định nghĩa.
  @IsEnum(BookingStatus)
  // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
  status?: BookingStatus;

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

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Đổi chuỗi query thành số để IsInt/Min/Max kiểm tra đúng kiểu.
  @Type(() => Number)
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(1).
  @Min(1)
  // Số trang bắt đầu từ 1.
  page?: number;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Đổi chuỗi query thành số để IsInt/Min/Max kiểm tra đúng kiểu.
  @Type(() => Number)
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(1).
  @Min(1)
  // Giới hạn giá trị lớn nhất theo Max(100).
  @Max(100)
  // Số bản ghi mỗi trang, mặc định 20.
  pageSize?: number;
}

// DTO RejectBookingDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class RejectBookingDto {
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(3, { message: 'Vui lòng nhập lý do từ chối (ít nhất 3 ký tự)' }).
  @MinLength(3, { message: 'Vui lòng nhập lý do từ chối (ít nhất 3 ký tự)' })
  // Giới hạn độ dài tối đa theo MaxLength(255).
  @MaxLength(255)
  // Lý do bảo trì hoặc chuyển trạng thái do người dùng cung cấp.
  reason: string;
}

// DTO ScheduleQueryDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class ScheduleQueryDto {
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from phải có dạng YYYY-MM-DD' })
  // Ngày bắt đầu của bộ lọc; thường lấy từ 00:00 giờ Việt Nam.
  from: string;

  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to phải có dạng YYYY-MM-DD' })
  // Ngày cuối bộ lọc; truy vấn dùng 00:00 ngày kế để bao trọn ngày cuối.
  to: string;
}

// DTO VenueScheduleQueryDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class VenueScheduleQueryDto {
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date phải có dạng YYYY-MM-DD' })
  // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
  date: string;
}
