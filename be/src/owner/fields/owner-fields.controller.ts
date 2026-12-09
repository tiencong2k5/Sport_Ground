// MỤC 2 - Controller mục 2: khai báo route, lấy user/params/body/query và chuyển sang service xử lý.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Đọc JSON body và gắn DTO cho dữ liệu đầu vào.
  Body,
  // Khai báo tiền tố đường dẫn HTTP của controller.
  Controller,
  Delete,
  Get,
  // Đọc tham số đường dẫn như venueId hoặc fieldId.
  Param,
  // Kiểm tra tham số ID có dạng UUID trước khi đưa vào handler.
  ParseUUIDPipe,
  Patch,
  Post,
  // Gắn các bước xác thực và kiểm tra duyệt trước handler.
  UseGuards,
} from '@nestjs/common';
// Nạp { CurrentUser } từ ../../auth/current-user.decorator để dùng trong file này.
import { CurrentUser } from '../../auth/current-user.decorator';
// Nạp { JwtAuthGuard } từ ../../auth/jwt-auth.guard để dùng trong file này.
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
// Nạp { AuthenticatedUser } từ ../../auth/jwt.strategy để dùng trong file này.
import { AuthenticatedUser } from '../../auth/jwt.strategy';
// Nạp { ApprovedOwnerGuard } từ ../common/approved-owner.guard để dùng trong file này.
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { CreateOwnerFieldDto, UpdateOwnerFieldDto } from './owner-field.dto';
// Nạp { OwnerFieldsService } từ ./owner-fields.service để dùng trong file này.
import { OwnerFieldsService } from './owner-fields.service';

// Xác thực JWT trước, rồi kiểm tra người dùng có vai trò OWNER và hồ sơ mới nhất đã được duyệt.
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner')
export class OwnerFieldsController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly fields: OwnerFieldsService) {}

  // @Get('venues/:venueId/fields'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('venues/:venueId/fields')
  findByVenue(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
  ) {
    return this.fields.findByVenue(user.userId, venueId);
  }

  // @Post('venues/:venueId/fields'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Post('venues/:venueId/fields')
  create(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: CreateOwnerFieldDto,
  ) {
    return this.fields.create(user.userId, venueId, input);
  }

  // @Get('fields/:fieldId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('fields/:fieldId')
  findOne(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.fields.findOne(user.userId, fieldId);
  }

  // @Patch('fields/:fieldId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Patch('fields/:fieldId')
  update(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: UpdateOwnerFieldDto,
  ) {
    return this.fields.update(user.userId, fieldId, input);
  }

  // @Delete('fields/:fieldId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Delete('fields/:fieldId')
  remove(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.fields.remove(user.userId, fieldId);
  }
}
