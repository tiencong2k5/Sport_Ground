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
  Post,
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
import { DateRangeQueryDto } from '../common/query-date.dto';
// Nạp { BlocksService } từ ./blocks.service để dùng trong file này.
import { BlocksService } from './blocks.service';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { CreateFieldBlockDto } from './field-block.dto';

// Xác thực JWT trước, rồi kiểm tra người dùng có vai trò OWNER và hồ sơ mới nhất đã được duyệt.
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner')
export class BlocksController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly blocks: BlocksService) {}

  // @Get('fields/:fieldId/blocks'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('fields/:fieldId/blocks')
  findByField(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    // Bộ lọc từ query string, đã được DTO kiểm tra kiểu/định dạng.
    @Query() query: DateRangeQueryDto,
  ) {
    return this.blocks.findByField(user.userId, fieldId, query);
  }

  // @Post('fields/:fieldId/blocks'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Post('fields/:fieldId/blocks')
  create(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID sân con cần truy vấn hoặc liên kết.
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    // Dữ liệu đã đi qua DTO; service tiếp tục kiểm tra các quy tắc nghiệp vụ.
    @Body() input: CreateFieldBlockDto,
  ) {
    return this.blocks.create(user.userId, fieldId, input);
  }

  // @Delete('blocks/:blockId'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Delete('blocks/:blockId')
  remove(
    // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
    @CurrentUser() user: AuthenticatedUser,
    // ID lịch khóa bảo trì.
    @Param('blockId', new ParseUUIDPipe()) blockId: string,
  ) {
    return this.blocks.remove(user.userId, blockId);
  }
}
