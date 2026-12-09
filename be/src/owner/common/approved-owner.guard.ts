import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { PrismaService } from '../../prisma/prisma.service';

/** Đọc trạng thái duyệt từ DB (không từ JWT) để dùng được ngay khi admin duyệt. */
@Injectable()
export class ApprovedOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user || !user.roles.includes('OWNER')) {
      throw new ForbiddenException('Chỉ chủ sân mới được thực hiện thao tác này');
    }

    const application = await this.prisma.ownerApplication.findFirst({
      where: { userId: user.userId },
      orderBy: { submittedAt: 'desc' },
      select: { status: true },
    });
    if (!application || application.status !== 'APPROVED') {
      throw new ForbiddenException('Tài khoản chủ sân chưa được duyệt');
    }
    return true;
  }
}
