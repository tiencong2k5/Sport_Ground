import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewOwnerApplicationDto } from './dto/review-owner-application.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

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
    return {
      ...details,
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
  ) {
    if (adminId === userId && status === 'LOCKED') {
      throw new ForbiddenException('Không thể tự khóa tài khoản Admin');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: { id: true, email: true, name: true, status: true },
    });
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
        select: { id: true, status: true },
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

  listComplaints() {
    return this.prisma.complaint.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        description: true,
        evidenceUrl: true,
        status: true,
        resolution: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
        booking: { select: { id: true, bookingCode: true } },
        assignedAdmin: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async updateComplaint(
    adminId: string,
    complaintId: string,
    input: UpdateComplaintDto,
  ) {
    if (
      ['RESOLVED', 'REJECTED'].includes(input.status) &&
      !input.resolution?.trim()
    ) {
      throw new BadRequestException('Cần ghi rõ kết quả xử lý khi đóng khiếu nại');
    }
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: { id: true },
    });
    if (!complaint) throw new NotFoundException('Complaint not found');

    return this.prisma.complaint.update({
      where: { id: complaintId },
      data: {
        status: input.status,
        resolution: input.resolution?.trim() || null,
        assignedAdminId: input.status === 'OPEN' ? null : adminId,
        ...(input.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
        ...(input.status !== 'RESOLVED' ? { resolvedAt: null } : {}),
      },
      select: {
        id: true,
        status: true,
        resolution: true,
        resolvedAt: true,
      },
    });
  }
}
