// MỤC 2 - Controller mục 2: khai báo route, lấy user/params/body/query và chuyển sang service xử lý.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Đọc JSON body và gắn DTO cho dữ liệu đầu vào.
  Body,
  // Khai báo tiền tố đường dẫn HTTP của controller.
  Controller,
  Get,
  // Đọc tham số đường dẫn như venueId hoặc fieldId.
  Param,
  // Kiểm tra tham số ID có dạng UUID trước khi đưa vào handler.
  ParseUUIDPipe,
  Patch,
  // Đọc bộ lọc từ query string.
  Query,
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
import {
  OwnerBookingQueryDto,
  RejectBookingDto,
  ScheduleQueryDto,
  VenueScheduleQueryDto,
} from './owner-booking.dto';
// Nạp { OwnerBookingsService } từ ./owner-bookings.service để dùng trong file này.
import { OwnerBookingsService } from './owner-bookings.service';

// Xác thực JWT trước, rồi kiểm tra người dùng có vai trò OWNER và hồ sơ mới nhất đã được duyệt.
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner')
export class OwnerBookingsController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly bookings: OwnerBookingsService) {}

  // @Get('bookings'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('bookings')
  findMine(@CurrentUser() user: AuthenticatedUser, @Query() query: OwnerBookingQueryDto) {
    return this.bookings.findMine(user.userId, query);
  }

  // @Patch('bookings/:bookingId/confirm'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Patch('bookings/:bookingId/confirm')
  confirm(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID đơn đặt sân để liên kết hoặc xem chi tiết từ ô lịch.
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
  ) {
    return this.bookings.confirm(user.userId, bookingId);
  }

  // @Patch('bookings/:bookingId/reject'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Patch('bookings/:bookingId/reject')
  reject(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID đơn đặt sân để liên kết hoặc xem chi tiết từ ô lịch.
    @Param('bookingId', new ParseUUIDPipe()) bookingId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: RejectBookingDto,
  ) {
    return this.bookings.reject(user.userId, bookingId, input.reason);
  }

  // @Get('fields/:fieldId/schedule'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('fields/:fieldId/schedule')
  fieldSchedule(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    // Bộ lọc từ query string, đã được DTO kiểm tra kiểu/định dạng.
    @Query() query: ScheduleQueryDto,
  ) {
    return this.bookings.fieldSchedule(user.userId, fieldId, query.from, query.to);
  }

  // @Get('venues/:venueId/schedule'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('venues/:venueId/schedule')
  venueSchedule(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    // Bộ lọc từ query string, đã được DTO kiểm tra kiểu/định dạng.
    @Query() query: VenueScheduleQueryDto,
  ) {
    return this.bookings.venueSchedule(user.userId, venueId, query.date);
  }
}
