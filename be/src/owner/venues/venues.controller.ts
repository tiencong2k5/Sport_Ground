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
// Nạp { ApprovedOwnerGuard } từ ../common/approved-owner.guard để dùng trong file này.
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
// Nạp DTO kiểm tra đầu vào của chức năng.
import {
  CreateVenueDto,
  SetOperatingHoursDto,
  UpdateVenueDto,
} from './venue.dto';
// Nạp { VenuesService } từ ./venues.service để dùng trong file này.
import { VenuesService } from './venues.service';

// Xác thực JWT trước, rồi kiểm tra người dùng có vai trò OWNER và hồ sơ mới nhất đã được duyệt.
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner/venues')
export class VenuesController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly venues: VenuesService) {}

  // @Get(): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get()
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.venues.findMine(user.userId);
  }

  // @Post(): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateVenueDto) {
    return this.venues.create(user.userId, input);
  }

  // @Get(':venueId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get(':venueId')
  findOne(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
  ) {
    return this.venues.findOne(user.userId, venueId);
  }

  // @Patch(':venueId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Patch(':venueId')
  update(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: UpdateVenueDto,
  ) {
    return this.venues.update(user.userId, venueId, input);
  }

  // @Delete(':venueId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Delete(':venueId')
  remove(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
  ) {
    return this.venues.remove(user.userId, venueId);
  }

  /** Cấu hình giờ mở/đóng cửa cho cả 7 ngày trong tuần. */
  // @Put(':venueId/hours'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Put(':venueId/hours')
  setHours(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID cụm sân ở cấu trúc API; trong schema mới được lưu bằng complexId.
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: SetOperatingHoursDto,
  ) {
    return this.venues.setHours(user.userId, venueId, input);
  }
}
