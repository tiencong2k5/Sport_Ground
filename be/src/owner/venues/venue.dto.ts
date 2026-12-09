// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator chuyển đổi/chuẩn hóa dữ liệu trước validation.
import { Transform, Type } from 'class-transformer';
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

// Hàm dùng chung cho Transform: nếu giá trị là chuỗi thì bỏ khoảng trắng đầu/cuối, kiểu khác được giữ để validator kiểm tra.
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// DTO CreateVenueDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class CreateVenueDto {
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(120).
  @MaxLength(120)
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name: string;

  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(5).
  @MinLength(5)
  // Giới hạn độ dài tối đa theo MaxLength(255).
  @MaxLength(255)
  // Địa chỉ của cụm sân hoặc hồ sơ kinh doanh.
  address: string;

  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(80).
  @MaxLength(80)
  // Quận/huyện; API có thể thay giá trị thiếu bằng chuỗi rỗng.
  district: string;

  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(80).
  @MaxLength(80)
  // Tên tỉnh/thành ở API, được ánh xạ từ/to province trong database.
  city: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(/^(0|\+84)\d{9,10}$/, { message: 'Số điện thoại không hợp lệ' })
  // Số điện thoại liên hệ.
  phone?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối đa theo MaxLength(2000).
  @MaxLength(2000)
  // Mô tả bổ sung của bản ghi.
  description?: string;

}

// DTO UpdateVenueDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class UpdateVenueDto {
  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(120).
  @MaxLength(120)
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(5).
  @MinLength(5)
  // Giới hạn độ dài tối đa theo MaxLength(255).
  @MaxLength(255)
  // Địa chỉ của cụm sân hoặc hồ sơ kinh doanh.
  address?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(80).
  @MaxLength(80)
  // Quận/huyện; API có thể thay giá trị thiếu bằng chuỗi rỗng.
  district?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(80).
  @MaxLength(80)
  // Tên tỉnh/thành ở API, được ánh xạ từ/to province trong database.
  city?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(/^(0|\+84)\d{9,10}$/, { message: 'Số điện thoại không hợp lệ' })
  // Số điện thoại liên hệ.
  phone?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối đa theo MaxLength(2000).
  @MaxLength(2000)
  // Mô tả bổ sung của bản ghi.
  description?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Yêu cầu boolean true/false, không phải chuỗi "true"/"false".
  @IsBoolean()
  // Cờ hoạt động của sân; false vẫn giữ bản ghi và lịch sử.
  isActive?: boolean;
}

// DTO OperatingHourDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class OperatingHourDto {
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(0).
  @Min(0)
  // Giới hạn giá trị lớn nhất theo Max(6).
  @Max(6)
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek: number;

  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(0).
  @Min(0)
  // Giới hạn giá trị lớn nhất theo Max(23 * 60 + 59).
  @Max(23 * 60 + 59)
  // Giờ mở cửa tính bằng phút theo Việt Nam.
  openMinute: number;

  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(0).
  @Min(0)
  // Giới hạn giá trị lớn nhất theo Max(23 * 60 + 59).
  @Max(23 * 60 + 59)
  // Giờ đóng cửa tính bằng phút theo Việt Nam.
  closeMinute: number;

  // Yêu cầu boolean true/false, không phải chuỗi "true"/"false".
  @IsBoolean()
  // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
  isClosed: boolean;
}

// DTO SetOperatingHoursDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class SetOperatingHoursDto {
  // Yêu cầu đầu vào là mảng.
  @IsArray()
  // Yêu cầu mảng có ít nhất số phần tử được khai báo.
  @ArrayMinSize(7)
  // Giới hạn số phần tử để tránh danh sách đầu vào quá lớn.
  @ArrayMaxSize(7)
  // Kiểm tra cả dữ liệu bên trong các object con; each=true áp dụng cho từng phần tử mảng.
  @ValidateNested({ each: true })
  // Tạo instance DTO con để các decorator validation trong phần tử được áp dụng.
  @Type(() => OperatingHourDto)
  days: OperatingHourDto[];
}
