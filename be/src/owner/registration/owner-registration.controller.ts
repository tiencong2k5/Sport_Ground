// MỤC 2 - Controller mục 2: khai báo route, lấy user/params/body/query và chuyển sang service xử lý.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Đọc JSON body và gắn DTO cho dữ liệu đầu vào.
  Body,
  // Khai báo tiền tố đường dẫn HTTP của controller.
  Controller,
  // Lỗi HTTP 403 khi người dùng không đủ quyền hoặc chưa được duyệt.
  ForbiddenException,
  Get,
  Post,
  Put,
  // Gắn các bước xác thực và kiểm tra duyệt trước handler.
  UseGuards,
} from '@nestjs/common';
// Nạp { CurrentUser } từ ../../auth/current-user.decorator để dùng trong file này.
import { CurrentUser } from '../../auth/current-user.decorator';
// Nạp { JwtAuthGuard } từ ../../auth/jwt-auth.guard để dùng trong file này.
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
// Nạp { AuthenticatedUser } từ ../../auth/jwt.strategy để dùng trong file này.
import { AuthenticatedUser } from '../../auth/jwt.strategy';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { OwnerBusinessDto, RegisterOwnerDto } from './owner-registration.dto';
// Nạp { OwnerRegistrationService } từ ./owner-registration.service để dùng trong file này.
import { OwnerRegistrationService } from './owner-registration.service';

// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner')
export class OwnerRegistrationController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly registration: OwnerRegistrationService) {}

  /** Đăng ký tài khoản chủ sân (công khai). Hồ sơ ở trạng thái PENDING. */
  // @Post('register'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Post('register')
  register(@Body() input: RegisterOwnerDto) {
    return this.registration.register(input);
  }

  /** Xem hồ sơ và trạng thái duyệt — dùng được cả khi chưa được duyệt. */
  // @Get('profile'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @UseGuards(JwtAuthGuard)
  // Đăng ký endpoint HTTP bằng Get('profile'); đường dẫn ghép với tiền tố controller.
  @Get('profile')
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    this.assertOwner(user);
    return this.registration.getProfile(user.userId);
  }

  // @Put('profile'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @UseGuards(JwtAuthGuard)
  // Đăng ký endpoint HTTP bằng Put('profile'); đường dẫn ghép với tiền tố controller.
  @Put('profile')
  updateProfile(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: OwnerBusinessDto,
  ) {
    this.assertOwner(user);
    return this.registration.updateProfile(user.userId, input);
  }

  // nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  private assertOwner(user: AuthenticatedUser) {
    if (!user.roles.includes('OWNER')) {
      // Dừng request với HTTP 403 vì chưa đủ điều kiện truy cập.
      throw new ForbiddenException('Chỉ chủ sân mới được thực hiện thao tác này');
    }
  }
}
