import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { canTransitionComplaint, ComplaintStatus } from './complaint-policy';
import { CreateComplaintDto } from './dto/create-complaint.dto';
import { CreateComplaintMessageDto } from './dto/create-complaint-message.dto';
import { CreateOwnerAppealDto } from './dto/create-owner-appeal.dto';
import { ComplaintsQueryDto } from './dto/complaints-query.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';

const complaintDetails = {
  user: { select: { id: true, name: true, email: true, phone: true } },
  assignedAdmin: { select: { id: true, name: true, email: true } },
  booking: {
    select: {
      id: true,
      bookingCode: true,
      status: true,
      startAt: true,
      endAt: true,
      totalPrice: true,
      user: { select: { id: true, name: true, email: true, phone: true } },
      slots: {
        select: { id: true, startAt: true, endAt: true, unitPrice: true, subtotal: true },
        orderBy: { startAt: 'asc' as const },
      },
      field: {
        select: {
          id: true,
          name: true,
          complex: {
            select: {
              id: true,
              name: true,
              address: true,
              ownerId: true,
              owner: { select: { id: true, name: true, email: true, phone: true } },
            },
          },
        },
      },
    },
  },
  history: {
    orderBy: { changedAt: 'asc' as const },
    include: { changedByUser: { select: { id: true, name: true, email: true } } },
  },
  messages: {
    orderBy: { createdAt: 'asc' as const },
    include: { sender: { select: { id: true, name: true, email: true } } },
  },
} satisfies Prisma.ComplaintInclude;

const complaintListDetails = {
  user: { select: { id: true, name: true, email: true, phone: true } },
  assignedAdmin: { select: { id: true, name: true, email: true } },
  booking: {
    select: {
      id: true,
      bookingCode: true,
      status: true,
      startAt: true,
      endAt: true,
      totalPrice: true,
      field: {
        select: {
          id: true,
          name: true,
          complex: {
            select: {
              id: true,
              name: true,
              address: true,
              ownerId: true,
              owner: { select: { id: true, name: true, email: true, phone: true } },
            },
          },
        },
      },
    },
  },
  _count: { select: { history: true, messages: true } },
} satisfies Prisma.ComplaintInclude;

@Injectable()
export class ComplaintsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(user: AuthenticatedUser, query: ComplaintsQueryDto = {}) {
    const where = this.participantWhere(user);
    if (query.status) where.status = query.status;
    if (query.category) where.category = query.category;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: inclusiveEndDate(query.to) } : {}),
      };
    }

    return this.prisma.complaint.findMany({
      where,
      include: complaintDetails,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async getForUser(user: AuthenticatedUser, complaintId: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      include: complaintDetails,
    });
    if (!complaint) throw new NotFoundException('Không tìm thấy khiếu nại');
    this.assertParticipant(user, complaint);
    return complaint;
  }

  async createForCustomer(user: AuthenticatedUser, input: CreateComplaintDto) {
    if (!input.bookingId) {
      throw new BadRequestException('Vui lòng chọn đơn đặt sân liên quan');
    }
    if (input.category === 'ACCOUNT_APPEAL') {
      throw new BadRequestException('Loại khiếu nại tài khoản không hợp lệ');
    }
    const booking = await this.prisma.booking.findFirst({
      where: { id: input.bookingId, userId: user.userId },
      select: { id: true },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt sân của bạn');
    return this.createComplaint({
      userId: user.userId,
      bookingId: booking.id,
      category: input.category,
      title: input.title.trim(),
      description: input.description.trim(),
      evidenceUrl: input.evidenceUrl?.trim() || null,
    });
  }

  async createAccountAppeal(
    ownerId: string,
    input: CreateOwnerAppealDto,
  ) {
    const owner = await this.prisma.user.findFirst({
      where: {
        id: ownerId,
        status: { in: ['LOCKED', 'BLOCKED'] },
        roles: { some: { role: { name: 'OWNER' } } },
      },
      select: { id: true },
    });
    if (!owner) {
      throw new ForbiddenException('Chủ sân không còn ở trạng thái bị khóa');
    }
    return this.createComplaint({
      userId: ownerId,
      bookingId: null,
      category: 'ACCOUNT_APPEAL',
      title: 'Kháng nghị khóa tài khoản chủ sân',
      description: input.description.trim(),
      evidenceUrl: input.evidenceUrl?.trim() || null,
    });
  }

  async listAccountAppeals(ownerId: string) {
    return this.prisma.complaint.findMany({
      where: { userId: ownerId, category: 'ACCOUNT_APPEAL' },
      include: complaintDetails,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getAccountAppeal(ownerId: string, complaintId: string) {
    const complaint = await this.prisma.complaint.findFirst({
      where: {
        id: complaintId,
        userId: ownerId,
        category: 'ACCOUNT_APPEAL',
      },
      include: complaintDetails,
    });
    if (!complaint) throw new NotFoundException('Không tìm thấy kháng nghị');
    return complaint;
  }

  async addUserMessage(
    user: AuthenticatedUser,
    complaintId: string,
    input: CreateComplaintMessageDto,
  ) {
    if (input.recipientLabel) {
      throw new BadRequestException('Chỉ Admin mới có thể yêu cầu một bên phản hồi');
    }
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      include: { booking: { select: { field: { select: { complex: { select: { ownerId: true } } } } } } },
    });
    if (!complaint) throw new NotFoundException('Không tìm thấy khiếu nại');
    this.assertParticipant(user, complaint);
    if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(complaint.status)) {
      throw new ConflictException('Khiếu nại đã kết thúc, không thể gửi thêm phản hồi');
    }
    return this.createMessage({
      complaintId,
      senderId: user.userId,
      content: input.content.trim(),
      attachmentUrl: input.attachmentUrl?.trim() || null,
      status: complaint.status === 'WAITING_RESPONSE' ? 'IN_PROGRESS' : undefined,
      note: complaint.status === 'WAITING_RESPONSE'
        ? `${user.name} đã gửi phản hồi được yêu cầu`
        : undefined,
      notifyUserIds: await this.getPartyIds(complaint, user.userId, true),
    });
  }

  async addLockedOwnerMessage(
    ownerId: string,
    complaintId: string,
    input: CreateComplaintMessageDto,
  ) {
    const complaint = await this.getAccountAppeal(ownerId, complaintId);
    if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(complaint.status)) {
      throw new ConflictException('Kháng nghị đã kết thúc, không thể gửi thêm phản hồi');
    }
    return this.createMessage({
      complaintId,
      senderId: ownerId,
      content: input.content.trim(),
      attachmentUrl: input.attachmentUrl?.trim() || null,
      status: complaint.status === 'WAITING_RESPONSE' ? 'IN_PROGRESS' : undefined,
      note: complaint.status === 'WAITING_RESPONSE'
        ? `${complaint.user.name} đã gửi phản hồi được yêu cầu`
        : undefined,
      notifyUserIds: await this.getPartyIds(complaint, ownerId, true),
    });
  }

  async listAdminComplaints(query: ComplaintsQueryDto) {
    const search = query.search?.trim();
    const searchOr: Prisma.ComplaintWhereInput[] = [];
    if (search) {
      searchOr.push(
        { booking: { bookingCode: { contains: search, mode: 'insensitive' } } },
        { title: { contains: search, mode: 'insensitive' } },
      );
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(search)) {
        searchOr.push({ id: search });
      }
    }
    const where: Prisma.ComplaintWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.assignedAdminId
        ? {
            assignedAdminId:
              query.assignedAdminId === 'unassigned' ? null : query.assignedAdminId,
          }
        : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: inclusiveEndDate(query.to) } : {}),
            },
          }
        : {}),
      ...(searchOr.length ? { OR: searchOr } : {}),
    };
    const complaints = await this.prisma.complaint.findMany({
      where,
      include: complaintListDetails,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return complaints.map(({ _count, ...complaint }) => ({
      ...complaint,
      history: [],
      messages: [],
      historyCount: _count.history,
      messageCount: _count.messages,
    }));
  }

  async getAdminComplaint(complaintId: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      include: complaintDetails,
    });
    if (!complaint) throw new NotFoundException('Không tìm thấy khiếu nại');
    return complaint;
  }

  async listAdministrators() {
    return this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        roles: { some: { role: { name: 'ADMIN' } } },
      },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
  }

  async updateAsAdmin(adminId: string, complaintId: string, input: UpdateComplaintDto) {
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.complaint.findUnique({
        where: { id: complaintId },
        include: {
          booking: { select: { field: { select: { complex: { select: { ownerId: true } } } } } },
          user: { select: { id: true, name: true } },
        },
      });
      if (!current) throw new NotFoundException('Không tìm thấy khiếu nại');
      const nextStatus: ComplaintStatus = input.status ?? (current.status as ComplaintStatus);
      if (!canTransitionComplaint(current.status, nextStatus)) {
        throw new ConflictException(`Không thể chuyển khiếu nại từ ${current.status} sang ${nextStatus}`);
      }
      if (nextStatus === 'WAITING_RESPONSE' && current.status !== 'WAITING_RESPONSE') {
        throw new BadRequestException('Hãy gửi yêu cầu bổ sung thông tin kèm lời nhắn');
      }
      if (
        ['RESOLVED', 'REJECTED'].includes(nextStatus) &&
        !(input.resolution?.trim() || current.resolution?.trim())
      ) {
        throw new BadRequestException('Cần ghi rõ kết luận trước khi giải quyết khiếu nại');
      }
      const assignedAdminId =
        input.assignedAdminId === undefined
          ? current.assignedAdminId ?? adminId
          : input.assignedAdminId;
      if (assignedAdminId) {
        const admin = await transaction.user.findFirst({
          where: {
            id: assignedAdminId,
            status: 'ACTIVE',
            roles: { some: { role: { name: 'ADMIN' } } },
          },
          select: { id: true },
        });
        if (!admin) throw new BadRequestException('Admin được phân công không hợp lệ hoặc đã bị khóa');
      }

      const update = await transaction.complaint.updateMany({
        where: { id: complaintId, status: current.status },
        data: {
          status: nextStatus,
          assignedAdminId,
          ...(input.resolution !== undefined
            ? { resolution: input.resolution.trim() || null }
            : {}),
          ...(nextStatus === 'RESOLVED' && current.status !== 'RESOLVED'
            ? { resolvedAt: new Date() }
            : {}),
          ...(nextStatus === 'CLOSED' ? { resolvedAt: current.resolvedAt ?? new Date() } : {}),
        },
      });
      if (update.count !== 1) {
        throw new ConflictException('Khiếu nại vừa được cập nhật bởi Admin khác');
      }
      const updated = await transaction.complaint.findUniqueOrThrow({
        where: { id: complaintId },
        select: {
          id: true,
          status: true,
          resolution: true,
          resolvedAt: true,
          assignedAdminId: true,
        },
      });
      const note = input.note?.trim() ||
        (assignedAdminId !== current.assignedAdminId
          ? `Phân công cho ${assignedAdminId === adminId ? 'Admin hiện tại' : 'Admin ' + assignedAdminId}`
          : nextStatus !== current.status
            ? `Cập nhật trạng thái: ${nextStatus}`
            : 'Cập nhật thông tin xử lý');
      await transaction.complaintHistory.create({
        data: {
          id: randomUUID(),
          complaintId,
          changedBy: adminId,
          oldStatus: current.status,
          newStatus: nextStatus,
          note,
        },
      });
      await this.notifyUsers(
        transaction,
        [current.userId, current.booking?.field.complex.ownerId ?? ''],
        {
        title: 'Cập nhật khiếu nại',
        content: `Khiếu nại "${current.title}" đã được cập nhật: ${nextStatus}.`,
        type: 'COMPLAINT_UPDATED',
        referenceId: complaintId,
        },
      );
      return updated;
    });
  }

  async addAdminMessage(
    adminId: string,
    complaintId: string,
    input: CreateComplaintMessageDto,
  ) {
    const current = await this.getAdminComplaint(complaintId);
    if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(current.status)) {
      throw new ConflictException('Khiếu nại đã kết thúc, không thể gửi thêm tin nhắn');
    }
    if (input.recipientLabel && !current.booking && current.category !== 'ACCOUNT_APPEAL') {
      throw new BadRequestException('Khiếu nại này không có bên nhận phù hợp');
    }
    const status = input.recipientLabel ? 'WAITING_RESPONSE' : undefined;
    if (status && current.status !== 'IN_PROGRESS') {
      throw new ConflictException('Chuyển khiếu nại sang Đang xử lý trước khi yêu cầu phản hồi');
    }
    const recipients =
      input.recipientLabel === 'OWNER'
        ? current.booking
          ? [current.booking.field.complex.owner.id]
          : [current.user.id]
        : input.recipientLabel === 'CUSTOMER'
          ? [current.user.id]
          : await this.getPartyIds(current, adminId, false);
    return this.createMessage({
      complaintId,
      senderId: adminId,
      content: input.content.trim(),
      attachmentUrl: input.attachmentUrl?.trim() || null,
      status,
      note: status
        ? `Admin yêu cầu ${input.recipientLabel === 'OWNER' ? 'chủ sân' : 'khách hàng'} bổ sung thông tin`
        : undefined,
      notifyUserIds: recipients.filter((id) => id !== adminId),
    });
  }

  private participantWhere(user: AuthenticatedUser): Prisma.ComplaintWhereInput {
    if (user.roles.includes('OWNER')) {
      return {
        OR: [
          { userId: user.userId },
          { booking: { field: { complex: { ownerId: user.userId } } } },
        ],
      };
    }
    return { userId: user.userId };
  }

  private assertParticipant(
    user: AuthenticatedUser,
    complaint: { userId: string; booking: { field: { complex: { ownerId: string } } } | null },
  ) {
    const isCustomer = complaint.userId === user.userId;
    const isOwner =
      user.roles.includes('OWNER') &&
      complaint.booking?.field.complex.ownerId === user.userId;
    if (!isCustomer && !isOwner) {
      throw new ForbiddenException('Bạn không có quyền truy cập khiếu nại này');
    }
  }

  private async createComplaint(input: {
    userId: string;
    bookingId: string | null;
    category: string;
    title: string;
    description: string;
    evidenceUrl: string | null;
  }) {
    const id = randomUUID();
    return this.prisma.$transaction(async (transaction) => {
      await transaction.complaint.create({
        data: { id, ...input, status: 'OPEN' },
      });
      await transaction.complaintHistory.create({
        data: {
          id: randomUUID(),
          complaintId: id,
          changedBy: input.userId,
          oldStatus: null,
          newStatus: 'OPEN',
          note: 'Khiếu nại được gửi',
        },
      });
      const admins = await transaction.user.findMany({
        where: {
          status: 'ACTIVE',
          roles: { some: { role: { name: 'ADMIN' } } },
        },
        select: { id: true },
      });
      await this.notifyUsers(transaction, admins.map(({ id: adminId }) => adminId), {
        title: 'Có khiếu nại mới',
        content: `Khiếu nại "${input.title}" vừa được gửi.`,
        type: 'COMPLAINT_CREATED',
        referenceId: id,
      });
      return transaction.complaint.findUniqueOrThrow({
        where: { id },
        include: complaintDetails,
      });
    });
  }

  private async createMessage(input: {
    complaintId: string;
    senderId: string;
    content: string;
    attachmentUrl: string | null;
    status?: ComplaintStatus;
    note?: string;
    notifyUserIds: string[];
  }) {
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.complaint.findUnique({
        where: { id: input.complaintId },
        select: { status: true, title: true },
      });
      if (!current) throw new NotFoundException('Không tìm thấy khiếu nại');
      const nextStatus: ComplaintStatus = input.status ?? (current.status as ComplaintStatus);
      if (!canTransitionComplaint(current.status, nextStatus)) {
        throw new ConflictException(`Không thể chuyển khiếu nại từ ${current.status} sang ${nextStatus}`);
      }
      if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(current.status)) {
        throw new ConflictException('Khiếu nại đã kết thúc, không thể gửi thêm tin nhắn');
      }
      const update = await transaction.complaint.updateMany({
        where: { id: input.complaintId, status: current.status },
        data: { status: nextStatus },
      });
      if (update.count !== 1) {
        throw new ConflictException('Khiếu nại vừa được cập nhật, hãy tải lại trang');
      }
      if (nextStatus !== current.status) {
        await transaction.complaintHistory.create({
          data: {
            id: randomUUID(),
            complaintId: input.complaintId,
            changedBy: input.senderId,
            oldStatus: current.status,
            newStatus: nextStatus,
            note: input.note ?? 'Có phản hồi mới trong quá trình xác minh',
          },
        });
      }
      const message = await transaction.complaintMessage.create({
        data: {
          id: randomUUID(),
          complaintId: input.complaintId,
          senderId: input.senderId,
          content: input.content,
          attachmentUrl: input.attachmentUrl,
        },
        include: { sender: { select: { id: true, name: true, email: true } } },
      });
      await this.notifyUsers(transaction, input.notifyUserIds, {
        title: 'Có phản hồi khiếu nại mới',
        content: `Có phản hồi mới trong khiếu nại "${current.title}".`,
        type: 'COMPLAINT_MESSAGE',
        referenceId: input.complaintId,
      });
      return message;
    });
  }

  private async getPartyIds(
    complaint: {
      userId: string;
      booking: { field: { complex: { ownerId: string } } } | null;
    },
    senderId: string,
    includeAdmins: boolean,
  ) {
    const ids = new Set([complaint.userId]);
    if (complaint.booking?.field.complex.ownerId) {
      ids.add(complaint.booking.field.complex.ownerId);
    }
    if (includeAdmins) {
      const admins = await this.prisma.user.findMany({
        where: {
          status: 'ACTIVE',
          roles: { some: { role: { name: 'ADMIN' } } },
        },
        select: { id: true },
      });
      admins.forEach(({ id }) => ids.add(id));
    }
    ids.delete(senderId);
    return [...ids];
  }

  private async notifyUsers(
    transaction: Prisma.TransactionClient,
    userIds: string[],
    notification: {
      title: string;
      content: string;
      type: string;
      referenceId: string;
    },
  ) {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    if (!uniqueIds.length) return;
    await transaction.notification.createMany({
      data: uniqueIds.map((userId) => ({
        id: randomUUID(),
        userId,
        ...notification,
        referenceType: 'COMPLAINT',
      })),
    });
  }
}

function inclusiveEndDate(value: string) {
  const end = new Date(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    end.setDate(end.getDate() + 1);
    end.setMilliseconds(end.getMilliseconds() - 1);
  }
  return end;
}
