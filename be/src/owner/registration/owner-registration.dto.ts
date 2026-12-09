// MỤC 2 - DTO mục 2: quy định dữ liệu hợp lệ trước khi service xử lý nghiệp vụ.
// Nạp các decorator chuyển đổi/chuẩn hóa dữ liệu trước validation.
import { Transform } from 'class-transformer';
// Nạp các decorator kiểm tra dữ liệu lúc nhận request.
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

// Hàm dùng chung cho Transform: nếu giá trị là chuỗi thì bỏ khoảng trắng đầu/cuối, kiểu khác được giữ để validator kiểm tra.
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const PHONE_PATTERN = /^(0|\+84)\d{9,10}$/;

// DTO OwnerBusinessDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class OwnerBusinessDto {
  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(120).
  @MaxLength(120)
  // Tên cơ sở kinh doanh trong hồ sơ chủ sân.
  businessName: string;

  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ' })
  // Số điện thoại liên hệ.
  phone: string;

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
}

// DTO RegisterOwnerDto: khai báo kiểu và các quy tắc kiểm tra dữ liệu nhận từ request.
export class RegisterOwnerDto extends OwnerBusinessDto {
  // Kiểm tra định dạng địa chỉ email.
  @IsEmail()
  // Email được dùng để tìm hoặc đăng nhập tài khoản.
  email: string;

  // Chuẩn hóa giá trị bằng hàm chuyển đổi trước khi dùng dữ liệu, ví dụ bỏ khoảng trắng hai đầu.
  @Transform(trim)
  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(2).
  @MinLength(2)
  // Giới hạn độ dài tối đa theo MaxLength(100).
  @MaxLength(100)
  // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
  name: string;

  // Yêu cầu giá trị là chuỗi.
  @IsString()
  // Giới hạn độ dài tối thiểu theo MinLength(8).
  @MinLength(8)
  // Giới hạn độ dài tối đa theo MaxLength(72).
  @MaxLength(72)
  // Kiểm tra chuỗi theo biểu thức chính quy được khai báo ngay dưới; service có thể cần kiểm tra nghiệp vụ thêm.
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    // Thông báo lỗi có thể hiển thị cho người gọi API.
    message: 'Mật khẩu phải có chữ thường, chữ hoa và chữ số',
  })
  // Mật khẩu đầu vào; không lưu nguyên văn vào database.
  password: string;
}
