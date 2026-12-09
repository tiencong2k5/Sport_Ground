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
  Put,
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
import { PriceQuoteQueryDto, SetPriceRulesDto } from './price-rule.dto';
// Nạp { PricingService } từ ./pricing.service để dùng trong file này.
import { PricingService } from './pricing.service';

// Xác thực JWT trước, rồi kiểm tra người dùng có vai trò OWNER và hồ sơ mới nhất đã được duyệt.
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner/fields/:fieldId')
export class PricingController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly pricing: PricingService) {}

  // @Get('price-rules'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('price-rules')
  getRules(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.pricing.getRules(user.userId, fieldId);
  }

  // @Put('price-rules'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Put('price-rules')
  setRules(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: SetPriceRulesDto,
  ) {
    return this.pricing.setRules(user.userId, fieldId, input);
  }

  /** Xem thử giá của một khoảng thời gian, ví dụ để kiểm tra bảng giá vừa nhập. */
  // @Get('price-quote'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('price-quote')
  quote(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    // Bộ lọc từ query string, đã được DTO kiểm tra kiểu/định dạng.
    @Query() query: PriceQuoteQueryDto,
  ) {
    return this.pricing.quoteForOwner(
      user.userId,
      fieldId,
      new Date(query.startAt),
      new Date(query.endAt),
    );
  }
}
