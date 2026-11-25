import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  OwnerStatus,
  Prisma,
  UserRole,
} from '../../generated/prisma/client';
import { AuthService } from '../../auth/auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { OwnerBusinessDto, RegisterOwnerDto } from './owner-registration.dto';

@Injectable()
export class OwnerRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  /** Tạo tài khoản chủ sân ở trạng thái chờ duyệt và trả về phiên đăng nhập. */
  async register(input: RegisterOwnerDto) {
    if (Buffer.byteLength(input.password, 'utf8') > 72) {
      throw new BadRequestException('Mật khẩu không được vượt quá 72 byte');
    }
    const email = input.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(input.password, 12);

    try {
      await this.prisma.user.create({
        data: {
          email,
          name: input.name,
          passwordHash,
          role: UserRole.OWNER,
          ownerProfile: {
            create: {
              businessName: input.businessName,
              phone: input.phone,
              address: input.address,
            },
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email đã được đăng ký');
      }
      throw error;
    }

    const session = await this.auth.login({ email, password: input.password });
    return { ...session, ownerProfile: await this.getProfile(session.user.id) };
  }

  async getProfile(userId: string) {
    const profile = await this.prisma.ownerProfile.findUnique({
      where: { userId },
      select: {
        businessName: true,
        phone: true,
        address: true,
        status: true,
        rejectReason: true,
        reviewedAt: true,
        createdAt: true,
      },
    });
    if (!profile) throw new NotFoundException('Không có hồ sơ chủ sân');
    return profile;
  }

  /**
   * Cập nhật thông tin doanh nghiệp. Nếu hồ sơ đang bị từ chối thì
   * lần cập nhật này được coi là nộp lại và chuyển về chờ duyệt.
   */
  async updateProfile(userId: string, input: OwnerBusinessDto) {
    const current = await this.getProfile(userId);
    await this.prisma.ownerProfile.update({
      where: { userId },
      data: {
        businessName: input.businessName,
        phone: input.phone,
        address: input.address,
        ...(current.status === OwnerStatus.REJECTED
          ? { status: OwnerStatus.PENDING, rejectReason: null, reviewedAt: null }
          : {}),
      },
    });
    return this.getProfile(userId);
  }
}
