import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewOwnerApplicationDto } from './dto/review-owner-application.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  listUsers() {
    return this.prisma.user.findMany({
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

  async updateUserStatus(
    adminId: string,
    userId: string,
    status: 'ACTIVE' | 'BLOCKED',
  ) {
    if (adminId === userId && status === 'BLOCKED') {
      throw new ForbiddenException('You cannot block your own admin account');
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
      },
    });
  }

  async updateComplaint(complaintId: string, input: UpdateComplaintDto) {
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
