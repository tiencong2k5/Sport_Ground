// MỤC 2 - Chặn API quản lý nếu tài khoản không có vai trò OWNER hoặc hồ sơ mới nhất chưa APPROVED.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  CanActivate,
  ExecutionContext,
  // Lỗi HTTP 403 khi người dùng không đủ quyền hoặc chưa được duyệt.
  ForbiddenException,
  // Cho NestJS quản lý lớp này như một provider có thể inject.
  Injectable,
} from '@nestjs/common';
// Nạp { AuthenticatedUser } từ ../../auth/jwt.strategy để dùng trong file này.
import { AuthenticatedUser } from '../../auth/jwt.strategy';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Chỉ cho phép chủ sân đã được admin duyệt. Dùng sau JwtAuthGuard:
 * `@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)`.
 *
 * Trạng thái duyệt đọc từ DB (không lấy từ JWT) để chủ sân dùng được
 * ngay sau khi admin duyệt mà không phải đăng nhập lại.
 */
// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class ApprovedOwnerGuard implements CanActivate {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Lấy request HTTP để đọc user do guard xác thực trước đó gắn vào.
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    // Người dùng đã xác thực hoặc tài khoản được tìm trong database.
    const user = request.user;
    // Tài khoản phải được xác thực và danh sách vai trò phải có OWNER.
    if (!user || !user.roles.includes('OWNER')) {
      // Dừng request với HTTP 403 vì chưa đủ điều kiện truy cập.
      throw new ForbiddenException('Chỉ chủ sân mới được thực hiện thao tác này');
    }

    // Hồ sơ chủ sân được truy vấn; thứ tự submittedAt giảm dần chọn hồ sơ mới nhất.
    const application = await this.prisma.ownerApplication.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { userId: user.userId },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { submittedAt: 'desc' },
      // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
      select: { status: true },
    });
    // Chỉ hồ sơ nộp gần nhất đã APPROVED mới được đi tiếp vào API quản lý.
    if (!application || application.status !== 'APPROVED') {
      // Dừng request với HTTP 403 vì chưa đủ điều kiện truy cập.
      throw new ForbiddenException('Tài khoản chủ sân chưa được duyệt');
    }
    // Cho phép request tiếp tục sau khi đã vượt qua các điều kiện kiểm tra.
    return true;
  }
}
