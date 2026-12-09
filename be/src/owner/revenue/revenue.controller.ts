// MỤC 2 - Controller mục 2: khai báo route, lấy user/params/body/query và chuyển sang service xử lý.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
// Nạp { CurrentUser } từ ../../auth/current-user.decorator để dùng trong file này.
import { CurrentUser } from '../../auth/current-user.decorator';
// Nạp { JwtAuthGuard } từ ../../auth/jwt-auth.guard để dùng trong file này.
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
// Nạp { AuthenticatedUser } từ ../../auth/jwt.strategy để dùng trong file này.
import { AuthenticatedUser } from '../../auth/jwt.strategy';
// Nạp { ApprovedOwnerGuard } từ ../common/approved-owner.guard để dùng trong file này.
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { RevenueQueryDto } from './revenue.dto';
// Nạp { RevenueService } từ ./revenue.service để dùng trong file này.
import { RevenueService } from './revenue.service';

// Xác thực JWT trước, rồi kiểm tra người dùng có vai trò OWNER và hồ sơ mới nhất đã được duyệt.
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
// Đặt tiền tố route; ứng dụng còn có tiền tố toàn cục /api/v1.
@Controller('owner')
export class RevenueController {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly revenue: RevenueService) {}

  // @Get('revenue'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('revenue')
  getRevenue(@CurrentUser() user: AuthenticatedUser, @Query() query: RevenueQueryDto) {
    return this.revenue.getRevenue(user.userId, query);
  }

  // @Get('overview'): nhận dữ liệu đã được kiểm tra và chuyển user.userId cùng tham số cho service; không tự xử lý database ở controller.
  @Get('overview')
  getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.revenue.getOverview(user.userId);
  }
}
