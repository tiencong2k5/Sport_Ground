// MỤC 2 - Quản lý khóa bảo trì; xử lý booking xung đột và ghi lịch sử trạng thái trong cùng transaction.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Lỗi HTTP 400 cho dữ liệu hoặc khoảng thời gian không hợp lệ.
  BadRequestException,
  // Lỗi HTTP 409 khi thao tác xung đột với dữ liệu/trạng thái hiện tại.
  ConflictException,
  // Cho NestJS quản lý lớp này như một provider có thể inject.
  Injectable,
  // Lỗi HTTP 404 khi không có tài nguyên trong phạm vi được phép.
  NotFoundException,
} from '@nestjs/common';
// Nạp randomUUID để sinh khóa định danh mới.
import { randomUUID } from 'node:crypto';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { BookingStatus, Prisma } from '../../generated/prisma/client';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp { occupyingBookingWhere } từ ../../bookings/booking-occupancy để dùng trong file này.
import { occupyingBookingWhere } from '../../bookings/booking-occupancy';
// Nạp dịch vụ kiểm tra tài nguyên thuộc chủ đăng nhập.
import { OwnershipService } from '../common/ownership.service';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { DateRangeQueryDto } from '../common/query-date.dto';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import { addDays, vnDateMinuteToInstant } from '../common/vn-time';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { CreateFieldBlockDto } from './field-block.dto';

// Giới hạn mỗi lần khóa bảo trì tối đa 90 ngày.
const MAX_BLOCK_DAYS = 90;

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class BlocksService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(
    // Dependency truy cập database bằng Prisma.
    private readonly prisma: PrismaService,
    // Dependency kiểm tra quyền sở hữu cụm/sân.
    private readonly ownership: OwnershipService,
  ) {}

  // Kiểm tra quyền; lấy lịch khóa giao bộ lọc ngày, mặc định chỉ lấy các lịch chưa kết thúc.
  async findByField(ownerId: string, fieldId: string, query: DateRangeQueryDto) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    return this.prisma.courtBlock.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: {
        // ID sân con cần truy vấn hoặc liên kết.
        fieldId,
        // Bổ sung điều kiện theo bộ lọc nếu người gọi có truyền giá trị; không có thì không giới hạn trường này.
        ...(query.to ? { startAt: { lt: vnDateMinuteToInstant(addDays(query.to, 1), 0) } } : {}),
        // Mặc định chỉ hiện các lịch bảo trì chưa kết thúc.
        // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
        endAt: { gt: query.from ? vnDateMinuteToInstant(query.from, 0) : new Date() },
      },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { startAt: 'asc' },
    });
  }

  // Kiểm tra khoảng khóa tối đa 90 ngày; báo xung đột hoặc từ chối booking và tạo block trong transaction Serializable.
  async create(ownerId: string, fieldId: string, input: CreateFieldBlockDto) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    // Chuyển/khai báo thời điểm bắt đầu để so sánh hoặc tính giá.
    const startAt = new Date(input.startAt);
    // Chuyển/khai báo thời điểm kết thúc để so sánh hoặc tính giá.
    const endAt = new Date(input.endAt);
    // Không chấp nhận khoảng thời gian kết thúc trước hoặc bằng lúc bắt đầu.
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    // Chặn thao tác với khoảng/đơn đã qua giờ kết thúc.
    if (endAt <= new Date()) throw new BadRequestException('Không thể khóa khoảng thời gian đã qua');
    // Giới hạn thời lượng khóa theo số ngày tối đa, đổi ngày sang mili giây để so sánh.
    if (endAt.getTime() - startAt.getTime() > MAX_BLOCK_DAYS * 24 * 3_600_000) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(`Mỗi lần chỉ khóa tối đa ${MAX_BLOCK_DAYS} ngày`);
    }

    // Tách khối có thể phát sinh lỗi để chuyển lỗi nghiệp vụ phù hợp và bảo đảm dọn tài nguyên nếu có finally.
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Các đơn giao thời gian bảo trì và đang chiếm lịch; dùng báo 409 hoặc chuyển REJECTED.
          const conflicts = await tx.booking.findMany({
            // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
            where: {
              // ID sân con cần truy vấn hoặc liên kết.
              fieldId,
              // Ghép điều kiện booking chiếm lịch từ helper dùng chung của phần đặt sân.
              ...occupyingBookingWhere(),
              // Thời điểm bắt đầu của khoảng thời gian.
              startAt: { lt: endAt },
              // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
              endAt: { gt: startAt },
            },
            // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
            select: {
              // Mã định danh của bản ghi.
              id: true,
              // Thời điểm bắt đầu của khoảng thời gian.
              startAt: true,
              // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
              endAt: true,
              // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
              status: true,
              // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
              user: { select: { name: true, email: true } },
            },
            // Quy định thứ tự của kết quả truy vấn.
            orderBy: { startAt: 'asc' },
          });

          // Chưa cho phép tự từ chối đơn xung đột thì trả 409 kèm danh sách ảnh hưởng.
          if (conflicts.length > 0 && !input.rejectConflicting) {
            // Dừng thao tác và trả HTTP 409 vì dữ liệu/trạng thái hiện tại xung đột với yêu cầu.
            throw new ConflictException({
              // Mã HTTP đi kèm thông báo lỗi nghiệp vụ.
              statusCode: 409,
              // Thông báo lỗi có thể hiển thị cho người gọi API.
              message: `Có ${conflicts.length} đơn đặt trùng thời gian bảo trì`,
              // Các đơn bị ảnh hưởng bởi khoảng bảo trì.
              conflicts,
            });
          }
          // Khi đã cho phép và có đơn giao lịch, chuyển các đơn sang REJECTED rồi ghi lịch sử.
          if (conflicts.length > 0) {
            // Cập nhật các bản ghi phù hợp đơn đặt sân trong cùng transaction; lỗi sẽ rollback cả giao dịch.
            await tx.booking.updateMany({
              // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
              where: { id: { in: conflicts.map((booking) => booking.id) } },
              // Các giá trị sẽ được ghi vào database trong thao tác này.
              data: {
                // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
                status: BookingStatus.REJECTED,
                // Lý do từ chối/hủy theo cột database, được đổi tên khi trả cổng chủ.
                cancellationReason: `Sân bảo trì${input.reason ? `: ${input.reason}` : ''}`,
              },
            });
            // Tạo nhiều bản ghi lịch sử thay đổi trạng thái đơn trong cùng transaction; lỗi sẽ rollback cả giao dịch.
            await tx.bookingStatusHistory.createMany({
              // Các giá trị sẽ được ghi vào database trong thao tác này.
              data: conflicts.map((booking) => ({
                // Mã định danh của bản ghi.
                id: randomUUID(),
                // ID đơn đặt sân để liên kết hoặc xem chi tiết từ ô lịch.
                bookingId: booking.id,
                // ID người thực hiện thay đổi trạng thái để lưu vết.
                changedBy: ownerId,
                // Trạng thái đơn trước khi xử lý.
                oldStatus: booking.status,
                // Trạng thái đơn sau khi xử lý.
                newStatus: BookingStatus.REJECTED,
                // Lý do bảo trì hoặc chuyển trạng thái do người dùng cung cấp.
                reason: `Sân bảo trì${input.reason ? `: ${input.reason}` : ''}`,
              })),
            });
          }

          // Lịch bảo trì có giao với ô/khoảng đang xét.
          const block = await tx.courtBlock.create({
            // Các giá trị sẽ được ghi vào database trong thao tác này.
            data: {
              // Mã định danh của bản ghi.
              id: randomUUID(),
              // ID sân con cần truy vấn hoặc liên kết.
              fieldId,
              // ID chủ sân tạo lịch bảo trì.
              createdBy: ownerId,
              // Thời điểm bắt đầu của khoảng thời gian.
              startAt,
              // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
              endAt,
              // Lý do bảo trì hoặc chuyển trạng thái do người dùng cung cấp.
              reason: input.reason,
              // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
              status: 'ACTIVE',
            },
          });
          // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
          return { block, rejectedBookingIds: conflicts.map((booking) => booking.id) };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      // Nhận diện lỗi Prisma để đổi mã lỗi kỹ thuật thành thông báo nghiệp vụ phù hợp.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        // Dừng thao tác và trả HTTP 409 vì dữ liệu/trạng thái hiện tại xung đột với yêu cầu.
        throw new ConflictException('Lịch vừa thay đổi, vui lòng thử lại');
      }
      // Ném lại lỗi chưa được xử lý để không che giấu lỗi hệ thống.
      throw error;
    }
  }

  // Kiểm tra block thuộc sân của chủ đăng nhập rồi xóa lịch khóa; không tự phục hồi booking đã bị từ chối.
  async remove(ownerId: string, blockId: string) {
    // Lịch bảo trì có giao với ô/khoảng đang xét.
    const block = await this.prisma.courtBlock.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: blockId, field: { complex: { ownerId } } },
      // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
      select: { id: true },
    });
    if (!block) throw new NotFoundException('Không tìm thấy lịch bảo trì');
    await this.prisma.courtBlock.delete({ where: { id: blockId } });
    // Báo lịch bảo trì đã được xóa khỏi database.
    return { deleted: true };
  }
}
