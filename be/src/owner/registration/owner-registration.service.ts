import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { Prisma } from '../../generated/prisma/client';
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
      await this.prisma.$transaction(async (transaction) => {
        const role = await transaction.role.upsert({
          where: { name: 'OWNER' },
          update: {},
          create: {
            id: randomUUID(),
            name: 'OWNER',
            description: 'Chủ sân',
          },
        });

        await transaction.user.create({
          data: {
            id: randomUUID(),
            email,
            name: input.name.trim(),
            phone: input.phone,
            passwordHash,
            roles: {
              create: {
                id: randomUUID(),
                role: { connect: { id: role.id } },
              },
            },
            ownerApplications: {
              create: {
                id: randomUUID(),
                businessName: input.businessName,
                representativeName: input.name.trim(),
                businessPhone: input.phone,
                businessAddress: input.address,
              },
            },
          },
        });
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
    const application = await this.prisma.ownerApplication.findFirst({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
      select: {
        businessName: true,
        businessPhone: true,
        businessAddress: true,
        status: true,
        reviewReason: true,
        reviewedAt: true,
        submittedAt: true,
      },
    });
    if (!application) throw new NotFoundException('Không có hồ sơ chủ sân');
    return {
      businessName: application.businessName,
      phone: application.businessPhone,
      address: application.businessAddress,
      status: application.status,
      rejectReason: application.reviewReason,
      reviewedAt: application.reviewedAt,
      createdAt: application.submittedAt,
    };
  }

  /**
   * Cập nhật thông tin doanh nghiệp. Nếu hồ sơ đang bị từ chối thì
   * lần cập nhật này được coi là nộp lại và chuyển về chờ duyệt.
   */
  async updateProfile(userId: string, input: OwnerBusinessDto) {
    const current = await this.prisma.ownerApplication.findFirst({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
    });
    if (!current) throw new NotFoundException('Không có hồ sơ chủ sân');

    await this.prisma.ownerApplication.update({
      where: { id: current.id },
      data: {
        businessName: input.businessName,
        businessPhone: input.phone,
        businessAddress: input.address,
        ...(current.status === 'REJECTED'
          ? { status: 'PENDING', reviewReason: null, reviewedAt: null }
          : {}),
      },
    });
    return this.getProfile(userId);
  }
}
