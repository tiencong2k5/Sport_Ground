// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator chuyển đổi/chuẩn hóa dữ liệu trước validation.
import { Transform, Type } from 'class-transformer';
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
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

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

// DTO PriceRuleDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class PriceRuleDto {
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(1).
  @MinLength(1)
  // Giới hạn độ dài tối đa theo MaxLength(150).
  @MaxLength(150)
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Đổi chuỗi query thành số để IsInt/Min/Max kiểm tra đúng kiểu.
  @Type(() => Number)
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Giới hạn giá trị nhỏ nhất theo Min(0).
  @Min(0)
  // Giới hạn giá trị lớn nhất theo Max(6).
  @Max(6)
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek?: number;

  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(timePattern)
  // Giờ bắt đầu của quy tắc giá, lưu trong cột TIME.
  startTime: string;

  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(timePattern)
  // Giờ kết thúc quy tắc; bộ tính giá quy ước 00:00 kết thúc là 24:00.
  endTime: string;

  // Đổi chuỗi query thành số để IsInt/Min/Max kiểm tra đúng kiểu.
  @Type(() => Number)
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
  // Kiểm tra chuỗi ngày/thời gian ISO trước khi chuyển sang Date ở service.
  @IsDateString()
  // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
  effectiveFrom?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Kiểm tra chuỗi ngày/thời gian ISO trước khi chuyển sang Date ở service.
  @IsDateString()
  // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
  effectiveTo?: string;

  // Trường không bắt buộc; validator bỏ qua giá trị null/undefined.
  @IsOptional()
  // Đổi chuỗi query thành số để IsInt/Min/Max kiểm tra đúng kiểu.
  @Type(() => Number)
  // Yêu cầu số nguyên, không chấp nhận chuỗi hoặc số thập phân nếu chưa được chuyển kiểu.
  @IsInt()
  // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
  priority?: number;
}

// DTO SetPriceRulesDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class SetPriceRulesDto {
  // Yêu cầu đầu vào là mảng.
  @IsArray()
  // Giới hạn số phần tử để tránh danh sách đầu vào quá lớn.
  @ArrayMaxSize(48)
  // Kiểm tra cả dữ liệu bên trong các object con; each=true áp dụng cho từng phần tử mảng.
  @ValidateNested({ each: true })
  // Tạo instance DTO con để các decorator validation trong phần tử được áp dụng.
  @Type(() => PriceRuleDto)
  rules: PriceRuleDto[];
}

// DTO PriceQuoteQueryDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class PriceQuoteQueryDto {
  // Kiểm tra chuỗi ngày/thời gian ISO trước khi chuyển sang Date ở service.
  @IsDateString()
  // Thời điểm bắt đầu của khoảng thời gian.
  startAt: string;

  // Kiểm tra chuỗi ngày/thời gian ISO trước khi chuyển sang Date ở service.
  @IsDateString()
  // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
  endAt: string;
}
