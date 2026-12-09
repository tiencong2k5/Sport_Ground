// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator chuyển đổi/chuẩn hóa dữ liệu trước validation.
import { Transform } from 'class-transformer';
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// Hàm dùng chung cho Transform: nếu giá trị là chuỗi thì bỏ khoảng trắng đầu/cuối, kiểu khác được giữ để validator kiểm tra.
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// DTO CreateOwnerFieldDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class CreateOwnerFieldDto {
  /** Ví dụ: "Sân 1", "Sân A" */
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(1).
  @MinLength(1)
  // Giới hạn độ dài tối đa theo MaxLength(60).
  @MaxLength(60)
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name: string;

  /** Ví dụ: "Bóng đá 5", "Bóng đá 7", "Cầu lông", "Pickleball" */
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(60).
  @MaxLength(60)
  // Môn thể thao; dữ liệu quan hệ được đổi về tên khi trả API.
  sportType: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối đa theo MaxLength(1000).
  @MaxLength(1000)
  // Mô tả bổ sung của bản ghi.
  description?: string;

  /** Giá mặc định (VNĐ/giờ) khi khung giờ không khớp quy tắc giá nào. */
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(0).
  @Min(0)
  // Giới hạn giá trị lớn nhất theo Max(100_000_000).
  @Max(100_000_000)
  // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
  pricePerHour: number;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chỉ chấp nhận một giá trị nằm trong danh sách cấu hình cho phép.
  @IsIn([30, 60, 90, 120])
  // Độ dài một ô lịch, tính bằng phút, lưu theo bản ghi OperatingHour.
  slotDuration?: number;
}

// DTO UpdateOwnerFieldDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class UpdateOwnerFieldDto {
  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(1).
  @MinLength(1)
  // Giới hạn độ dài tối đa theo MaxLength(60).
  @MaxLength(60)
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(60).
  @MaxLength(60)
  // Môn thể thao; dữ liệu quan hệ được đổi về tên khi trả API.
  sportType?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối đa theo MaxLength(1000).
  @MaxLength(1000)
  // Mô tả bổ sung của bản ghi.
  description?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(0).
  @Min(0)
  // Giới hạn giá trị lớn nhất theo Max(100_000_000).
  @Max(100_000_000)
  // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
  pricePerHour?: number;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Yêu cầu boolean true/false, không phải chuỗi "true"/"false".
  @IsBoolean()
  // Cờ hoạt động của sân; false vẫn giữ bản ghi và lịch sử.
  isActive?: boolean;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chỉ chấp nhận một giá trị nằm trong danh sách cấu hình cho phép.
  @IsIn([30, 60, 90, 120])
  // Độ dài một ô lịch, tính bằng phút, lưu theo bản ghi OperatingHour.
  slotDuration?: number;
}
