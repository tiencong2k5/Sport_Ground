import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BookingStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewOwnerApplicationDto } from './dto/review-owner-application.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getAnalytics(rawDays?: number) {
    const days = Math.min(Math.max(Math.trunc(rawDays ?? 30) || 30, 7), 180);
    const since = new Date(Date.now() - days * 86_400_000);
    const [daily, byStatus, bySport, topVenues, complaintsByStatus, signups] =
      await Promise.all([
        this.prisma.$queryRaw<{ day: string; bookings: number; revenue: number }[]>`
          SELECT to_char(date_trunc('day', "startAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day,
                 COUNT(*)::int AS bookings,
                 COALESCE(SUM("totalPrice") FILTER (WHERE status IN ('CONFIRMED','COMPLETED')), 0)::float AS revenue
          FROM "Booking" WHERE "startAt" >= ${since} AND "startAt" <= now()
          GROUP BY 1 ORDER BY 1`,
        this.prisma.$queryRaw<{ status: string; count: number }[]>`
          SELECT status::text AS status, COUNT(*)::int AS count FROM "Booking"
          WHERE "startAt" >= ${since} GROUP BY 1 ORDER BY 2 DESC`,
        this.prisma.$queryRaw<{ sport: string; bookings: number; revenue: number }[]>`
          SELECT st.name AS sport, COUNT(*)::int AS bookings,
                 COALESCE(SUM(b."totalPrice") FILTER (WHERE b.status IN ('CONFIRMED','COMPLETED')), 0)::float AS revenue
          FROM "Booking" b JOIN "SportField" f ON f.id = b."fieldId"
          JOIN "SportType" st ON st.id = f."sportTypeId"
          WHERE b."startAt" >= ${since} GROUP BY 1 ORDER BY 3 DESC`,
        this.prisma.$queryRaw<{ venue: string; bookings: number; revenue: number }[]>`
          SELECT c.name AS venue, COUNT(*)::int AS bookings,
                 COALESCE(SUM(b."totalPrice") FILTER (WHERE b.status IN ('CONFIRMED','COMPLETED')), 0)::float AS revenue
          FROM "Booking" b JOIN "SportField" f ON f.id = b."fieldId"
          JOIN "CourtComplex" c ON c.id = f."complexId"
          WHERE b."startAt" >= ${since} GROUP BY 1 ORDER BY 3 DESC LIMIT 8`,
        this.prisma.$queryRaw<{ status: string; count: number }[]>`
          SELECT status, COUNT(*)::int AS count FROM "Complaint" GROUP BY 1 ORDER BY 2 DESC`,
        this.prisma.$queryRaw<{ day: string; count: number }[]>`
          SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
          FROM "User" WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
      ]);
    return { days, daily, byStatus, bySport, topVenues, complaintsByStatus, signups };
  }

  async getDashboard() {
    const [
      totalUsers,
      totalOwners,
      totalComplexes,
      totalFields,
      totalBookings,
      revenue,
      totalComplaints,
      pendingOwnerApplications,
      recentUsers,
      recentComplaints,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({
        where: { roles: { some: { role: { name: 'OWNER' } } } },
      }),
      this.prisma.courtComplex.count(),
      this.prisma.sportField.count(),
      this.prisma.booking.count(),
      this.prisma.booking.aggregate({
        where: {
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
        },
        _sum: { totalPrice: true },
      }),
      this.prisma.complaint.count(),
      this.prisma.ownerApplication.count({ where: { status: 'PENDING' } }),
      this.prisma.user.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          createdAt: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      }),
      this.prisma.complaint.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          status: true,
          createdAt: true,
          user: { select: { name: true } },
          booking: { select: { bookingCode: true } },
        },
      }),
    ]);

    return {
      totals: {
        totalUsers,
        totalOwners,
        totalComplexes,
        totalFields,
        totalBookings,
        totalRevenue: Number(revenue._sum.totalPrice ?? 0),
        totalComplaints,
        pendingOwnerApplications,
      },
      recentUsers,
      recentComplaints,
    };
  }

  listOwners() {
    return this.prisma.user.findMany({
      where: { roles: { some: { role: { name: 'OWNER' } } } },
      take: 100,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        lockedAt: true,
        lockedReason: true,
        createdAt: true,
        roles: { select: { role: { select: { name: true } } } },
        ownerApplications: {
          take: 1,
          orderBy: { submittedAt: 'desc' },
          select: {
            id: true,
            businessName: true,
            status: true,
            reviewReason: true,
            submittedAt: true,
          },
        },
        _count: { select: { courtComplexes: true } },
      },
    });
  }

  listUsers(search?: string) {
    const normalizedSearch = search?.trim();
    return this.prisma.user.findMany({
      where: {
        roles: { some: { role: { name: 'CUSTOMER' } } },
        ...(normalizedSearch
          ? {
              OR: [
                { name: { contains: normalizedSearch, mode: 'insensitive' as const } },
                { email: { contains: normalizedSearch, mode: 'insensitive' as const } },
                { phone: { contains: normalizedSearch, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      take: 100,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        status: true,
        lockedAt: true,
        lockedReason: true,
        createdAt: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    });
  }

  async getUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        status: true,
        lockedAt: true,
        lockedReason: true,
        lockedById: true,
        createdAt: true,
        roles: { select: { role: { select: { name: true } } } },
        ownerApplications: {
          take: 1,
          orderBy: { submittedAt: 'desc' },
          select: {
            id: true,
            businessName: true,
            representativeName: true,
            businessAddress: true,
            businessPhone: true,
            description: true,
            documentUrl: true,
            status: true,
            reviewReason: true,
            submittedAt: true,
            reviewedAt: true,
          },
        },
        statusHistory: {
          take: 20,
          orderBy: { changedAt: 'desc' },
          include: {
            changedByUser: { select: { id: true, name: true, email: true } },
          },
        },
        bookings: {
          take: 8,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            bookingCode: true,
            status: true,
            startAt: true,
            totalPrice: true,
            field: {
              select: { name: true, complex: { select: { name: true } } },
            },
          },
        },
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            complex: { select: { name: true } },
          },
        },
        complaints: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            status: true,
            createdAt: true,
          },
        },
        _count: { select: { bookings: true, reviews: true, complaints: true } },
      },
    });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    const { _count, ...details } = user;
    const isOwner = details.roles.some(({ role }) => role.name === 'OWNER');
    let ownerImpact: {
      suspendedFields: number;
      upcomingConfirmedCount: number;
      upcomingConfirmedBookings: {
        id: string;
        bookingCode: string;
        startAt: Date;
        endAt: Date;
        totalPrice: number;
        customer: { id: string; name: string; email: string; phone: string | null };
        field: { name: string; complex: { name: string } };
      }[];
    } | null = null;
    if (isOwner) {
      const now = new Date();
      const upcomingWhere: Prisma.BookingWhereInput = {
        status: BookingStatus.CONFIRMED,
        startAt: { gte: now },
        field: { complex: { ownerId: userId } },
      };
      const [suspendedFields, upcomingConfirmedCount, upcomingBookings] =
        await Promise.all([
          this.prisma.sportField.count({
            where: { ownerSuspended: true, complex: { ownerId: userId } },
          }),
          this.prisma.booking.count({ where: upcomingWhere }),
          this.prisma.booking.findMany({
            where: upcomingWhere,
            orderBy: { startAt: 'asc' },
            take: 100,
            select: {
              id: true,
              bookingCode: true,
              startAt: true,
              endAt: true,
              totalPrice: true,
              user: { select: { id: true, name: true, email: true, phone: true } },
              field: {
                select: { name: true, complex: { select: { name: true } } },
              },
            },
          }),
        ]);
      ownerImpact = {
        suspendedFields,
        upcomingConfirmedCount,
        upcomingConfirmedBookings: upcomingBookings.map((booking) => ({
          ...booking,
          totalPrice: Number(booking.totalPrice),
          customer: booking.user,
        })),
      };
    }
    return {
      ...details,
      ownerImpact,
      bookings: details.bookings.map((booking) => ({
        ...booking,
        totalPrice: Number(booking.totalPrice),
      })),
      activityCounts: _count,
    };
  }

  async updateUserStatus(
    adminId: string,
    userId: string,
    status: 'ACTIVE' | 'LOCKED',
    reason?: string,
  ) {
    if (adminId === userId && status === 'LOCKED') {
      throw new ForbiddenException('Không thể tự khóa tài khoản Admin');
    }
    if (status === 'LOCKED' && !reason?.trim()) {
      throw new BadRequestException('Cần ghi rõ lý do khóa tài khoản');
    }
    return this.prisma.$transaction(async (transaction) => {
      const target = await transaction.user.findUnique({
        where: { id: userId },
        include: { roles: { include: { role: true } } },
      });
      if (!target) throw new NotFoundException('Không tìm thấy tài khoản');
      if ((target.status === 'ACTIVE') === (status === 'ACTIVE')) {
        throw new ConflictException(
          status === 'LOCKED' ? 'Tài khoản đã bị khóa' : 'Tài khoản đang hoạt động',
        );
      }

      const isOwner = target.roles.some(({ role }) => role.name === 'OWNER');
      const lockedAt = status === 'LOCKED' ? new Date() : target.lockedAt;
      const updated = await transaction.user.update({
        where: { id: userId },
        data: {
          status,
          tokenVersion: { increment: 1 },
          ...(status === 'LOCKED'
            ? {
                lockedAt,
                lockedReason: reason?.trim(),
                lockedById: adminId,
              }
            : {}),
        },
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          lockedAt: true,
          lockedReason: true,
        },
      });
      await transaction.userStatusHistory.create({
        data: {
          id: randomUUID(),
          userId,
          changedBy: adminId,
          oldStatus: target.status,
          newStatus: status,
          reason: status === 'LOCKED'
            ? reason?.trim()
            : 'Tài khoản được mở khóa bởi Admin',
        },
      });

      let suspendedFieldCount = 0;
      let upcomingConfirmedCount = 0;
      if (isOwner && status === 'LOCKED') {
        const now = new Date();
        const suspended = await transaction.sportField.updateMany({
          where: {
            isActive: true,
            complex: { ownerId: userId },
          },
          data: { isActive: false, ownerSuspended: true },
        });
        suspendedFieldCount = suspended.count;
        upcomingConfirmedCount = await transaction.booking.count({
          where: {
            status: BookingStatus.CONFIRMED,
            startAt: { gte: now },
            field: { complex: { ownerId: userId } },
          },
        });
      }

      await transaction.notification.create({
        data: {
          id: randomUUID(),
          userId,
          title: status === 'LOCKED'
            ? isOwner
              ? 'Tài khoản chủ sân đã bị khóa'
              : 'Tài khoản đã bị khóa'
            : 'Tài khoản đã được mở khóa',
          content:
            status === 'LOCKED'
              ? isOwner
                ? `Tài khoản của bạn đã bị khóa. Lý do: ${reason?.trim()}. ${upcomingConfirmedCount} lịch đã xác nhận được giữ nguyên; ${suspendedFieldCount} sân tạm ngừng nhận đặt mới. Bạn vẫn có thể đăng nhập để gửi kháng nghị.`
                : `Tài khoản của bạn đã bị khóa. Lý do: ${reason?.trim()}.`
              : 'Tài khoản của bạn đã được mở khóa. Các sân tạm ngừng cần được Admin xem xét khôi phục trước khi nhận đặt mới.',
          type: status === 'LOCKED' ? 'ACCOUNT_LOCKED' : 'ACCOUNT_UNLOCKED',
          referenceId: userId,
          referenceType: 'USER',
        },
      });
      return {
        ...updated,
        suspendedFieldCount,
        upcomingConfirmedCount,
      };
    });
  }

  async restoreOwnerFields(ownerId: string) {
    const owner = await this.prisma.user.findUnique({
      where: { id: ownerId },
      select: {
        status: true,
        roles: { select: { role: { select: { name: true } } } },
      },
    });
    if (!owner || !owner.roles.some(({ role }) => role.name === 'OWNER')) {
      throw new NotFoundException('Không tìm thấy tài khoản chủ sân');
    }
    if (owner.status !== 'ACTIVE') {
      throw new ConflictException('Chỉ có thể khôi phục sân sau khi mở khóa tài khoản');
    }
    const result = await this.prisma.sportField.updateMany({
      where: { ownerSuspended: true, complex: { ownerId } },
      data: { ownerSuspended: false, isActive: true },
    });
    return { ownerId, restoredFieldCount: result.count };
  }

  listOwnerApplications() {
    return this.prisma.ownerApplication.findMany({
      take: 100,
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        businessName: true,
        representativeName: true,
        businessAddress: true,
        businessPhone: true,
        description: true,
        status: true,
        reviewReason: true,
        submittedAt: true,
        reviewedAt: true,
        user: { select: { id: true, email: true, name: true, phone: true } },
      },
    });
  }

  async reviewOwnerApplication(
    adminId: string,
    applicationId: string,
    input: ReviewOwnerApplicationDto,
  ) {
    if (input.status === 'REJECTED' && !input.reason?.trim()) {
      throw new BadRequestException('Cần ghi rõ lý do từ chối hồ sơ');
    }
    return this.prisma.$transaction(async (transaction) => {
      const application = await transaction.ownerApplication.findUnique({
        where: { id: applicationId },
        select: { id: true, status: true, userId: true, businessName: true },
      });
      if (!application) {
        throw new NotFoundException('Owner application not found');
      }
      if (application.status !== 'PENDING') {
        throw new ConflictException('This owner application has already been reviewed');
      }

      const updated = await transaction.ownerApplication.updateMany({
        where: { id: applicationId, status: 'PENDING' },
        data: {
          status: input.status,
          reviewedBy: adminId,
          reviewReason: input.reason?.trim() || null,
          reviewedAt: new Date(),
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException('This owner application has already been reviewed');
      }
      await transaction.notification.create({
        data: {
          id: randomUUID(),
          userId: application.userId,
          title: input.status === 'APPROVED' ? 'Hồ sơ chủ sân đã được duyệt' : 'Hồ sơ chủ sân bị từ chối',
          content: input.status === 'APPROVED'
            ? `Hồ sơ ${application.businessName} đã được duyệt. Bạn có thể bắt đầu quản lý sân.`
            : `Hồ sơ ${application.businessName} bị từ chối. Lý do: ${input.reason?.trim()}`,
          type: input.status === 'APPROVED' ? 'OWNER_APPLICATION_APPROVED' : 'OWNER_APPLICATION_REJECTED',
          referenceId: application.id,
          referenceType: 'OWNER_APPLICATION',
        },
      });
      return transaction.ownerApplication.findUniqueOrThrow({
        where: { id: applicationId },
        select: {
          id: true,
          status: true,
          reviewReason: true,
          reviewedAt: true,
        },
      });
    });
  }

}
