import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { OwnerStatus, UserRole } from '../../generated/prisma/client';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Chỉ cho phép chủ sân đã được admin duyệt. Dùng sau JwtAuthGuard:
 * `@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)`.
 *
 * Trạng thái duyệt đọc từ DB (không lấy từ JWT) để chủ sân dùng được
 * ngay sau khi admin duyệt mà không phải đăng nhập lại.
 */
@Injectable()
export class ApprovedOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user || user.role !== UserRole.OWNER) {
      throw new ForbiddenException('Chỉ chủ sân mới được thực hiện thao tác này');
    }

    const profile = await this.prisma.ownerProfile.findUnique({
      where: { userId: user.userId },
      select: { status: true },
    });
    if (!profile || profile.status !== OwnerStatus.APPROVED) {
      throw new ForbiddenException('Tài khoản chủ sân chưa được duyệt');
    }
    return true;
  }
}
