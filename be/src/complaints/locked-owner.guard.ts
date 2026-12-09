import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/jwt.strategy';

interface LockedOwnerRequest extends Request {
  user?: AuthenticatedUser;
}

interface LockedOwnerPayload {
  sub: string;
  tokenUse: string;
  tokenVersion?: number;
}

@Injectable()
export class LockedOwnerGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<LockedOwnerRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Vui lòng đăng nhập để gửi khiếu nại');
    }

    let payload: LockedOwnerPayload;
    try {
      payload = await this.jwt.verifyAsync<LockedOwnerPayload>(token);
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    }
    if (!payload.sub || payload.tokenUse !== 'access') {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { roles: { include: { role: true } } },
    });
    const roles = user?.roles.map(({ role }) => role.name) ?? [];
    if (
      !user ||
      !['LOCKED', 'BLOCKED'].includes(user.status) ||
      !roles.includes('OWNER') ||
      (payload.tokenVersion ?? 0) !== user.tokenVersion
    ) {
      throw new ForbiddenException('Chức năng này chỉ dành cho chủ sân đang bị khóa');
    }

    request.user = {
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      roles,
      status: user.status,
    };
    return true;
  }
}
