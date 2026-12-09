// MỤC 2 - Lấy đơn thuộc chủ sân, duyệt/từ chối có lịch sử thay đổi và trả lịch theo sân/cụm sân.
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
// Nạp { AvailabilityService } từ ../availability/availability.service để dùng trong file này.
import { AvailabilityService } from '../availability/availability.service';
// Nạp dịch vụ kiểm tra tài nguyên thuộc chủ đăng nhập.
import { OwnershipService } from '../common/ownership.service';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import { addDays, vnDateMinuteToInstant } from '../common/vn-time';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { OwnerBookingQueryDto } from './owner-booking.dto';

// Cấu hình lấy đơn kèm khách và sân/cụm; không lấy passwordHash của khách.
const bookingInclude = {
  // Thông tin khách/người dùng liên quan; select giới hạn các trường trả về.
  user: { select: { id: true, name: true, email: true } },
  field: {
    // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
    include: {
      // Môn thể thao; dữ liệu quan hệ được đổi về tên khi trả API.
      sportType: true,
      // Quan hệ tới cụm sân để kiểm tra chủ sở hữu hoặc đọc thông tin địa điểm.
      complex: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.BookingInclude;
// Suy ra kiểu bản ghi Prisma kèm đúng các quan hệ đã include, tránh tự khai báo sai cấu trúc.
type OwnerBookingRecord = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class OwnerBookingsService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(
    // Dependency truy cập database bằng Prisma.
    private readonly prisma: PrismaService,
    // Dependency kiểm tra quyền sở hữu cụm/sân.
    private readonly ownership: OwnershipService,
    // Dependency sinh lịch và kiểm tra khả dụng của sân.
    private readonly availability: AvailabilityService,
  ) {}

  // Lọc đơn theo sở hữu/trạng thái/ngày và phân trang; tab PENDING chỉ lấy đơn chưa qua giờ kết thúc.
  async findMine(ownerId: string, query: OwnerBookingQueryDto) {
    // Dùng trang được yêu cầu, mặc định trang 1.
    const page = query.page ?? 1;
    // Dùng kích thước trang được yêu cầu, mặc định 20.
    const pageSize = query.pageSize ?? 20;
    // Xây dựng bộ lọc Prisma theo quyền sở hữu, trạng thái và khoảng ngày.
    const where: Prisma.BookingWhereInput = {
      field: {
        // Quan hệ tới cụm sân để kiểm tra chủ sở hữu hoặc đọc thông tin địa điểm.
        complex: { ownerId, ...(query.venueId ? { id: query.venueId } : {}) },
        // Bổ sung điều kiện theo bộ lọc nếu người gọi có truyền giá trị; không có thì không giới hạn trường này.
        ...(query.fieldId ? { id: query.fieldId } : {}),
      },
      // Bổ sung điều kiện theo bộ lọc nếu người gọi có truyền giá trị; không có thì không giới hạn trường này.
      ...(query.status ? { status: query.status } : {}),
      // Khi lọc tab chờ duyệt, chỉ lấy đơn chưa qua endAt; không tự xóa hay đổi trạng thái đơn cũ.
      ...(query.status === BookingStatus.PENDING ? { endAt: { gt: new Date() } } : {}),
      // Bổ sung điều kiện theo bộ lọc nếu người gọi có truyền giá trị; không có thì không giới hạn trường này.
      ...(query.from || query.to
        ? {
            // Thời điểm bắt đầu của khoảng thời gian.
            startAt: {
              // Bổ sung điều kiện theo bộ lọc nếu người gọi có truyền giá trị; không có thì không giới hạn trường này.
              ...(query.from ? { gte: vnDateMinuteToInstant(query.from, 0) } : {}),
              // Bổ sung điều kiện theo bộ lọc nếu người gọi có truyền giá trị; không có thì không giới hạn trường này.
              ...(query.to ? { lt: vnDateMinuteToInstant(addDays(query.to, 1), 0) } : {}),
            },
          }
        : {}),
    };

    // Chờ các truy vấn trong transaction và nhận lần lượt kết quả theo thứ tự khai báo.
    const [records, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where,
        // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
        include: bookingInclude,
        // Quy định thứ tự của kết quả truy vấn.
        orderBy: { startAt: query.status === BookingStatus.PENDING ? 'asc' : 'desc' },
        // Bỏ qua các bản ghi của những trang trước.
        skip: (page - 1) * pageSize,
        // Giới hạn số bản ghi trả về.
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return { items: records.map((booking) => this.toOwnerBooking(booking)), total, page, pageSize };
  }

  // Chỉ xác nhận đơn PENDING còn trong thời gian xử lý; cập nhật trạng thái và ghi lịch sử trong cùng transaction.
  async confirm(ownerId: string, bookingId: string) {
    // Đơn đặt sân đang kiểm tra hoặc giao với khoảng thời gian.
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    // Chỉ cho phép xử lý đơn còn chờ duyệt; trạng thái khác sẽ bị trả 409.
    this.assertPending(booking.status);
    // Chặn thao tác với khoảng/đơn đã qua giờ kết thúc.
    if (booking.endAt <= new Date()) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Đơn đã quá giờ chơi, không thể xác nhận');
    }

    // Gom các thao tác bên dưới vào một giao dịch; lỗi sẽ hoàn tác các thay đổi trong giao dịch.
    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.booking.updateMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { id: bookingId, status: BookingStatus.PENDING },
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: {
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: BookingStatus.CONFIRMED,
          // ID người chủ sân đã xác nhận đơn.
          confirmedBy: ownerId,
          // Thời điểm chủ sân xác nhận đơn.
          confirmedAt: new Date(),
        },
      });
      // Không cập nhật được đơn PENDING nghĩa là request khác đã xử lý trước; báo xung đột thay vì ghi đè.
      if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
      // Tạo một bản ghi lịch sử thay đổi trạng thái đơn trong cùng transaction; lỗi sẽ rollback cả giao dịch.
      await transaction.bookingStatusHistory.create({
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: {
          // Mã định danh của bản ghi.
          id: randomUUID(),
          // ID đơn đặt sân để liên kết hoặc xem chi tiết từ ô lịch.
          bookingId,
          // ID người thực hiện thay đổi trạng thái để lưu vết.
          changedBy: ownerId,
          // Trạng thái đơn trước khi xử lý.
          oldStatus: BookingStatus.PENDING,
          // Trạng thái đơn sau khi xử lý.
          newStatus: BookingStatus.CONFIRMED,
        },
      });
    });
    // Đọc lại đơn đã xác nhận để trả dữ liệu kèm quan hệ cho API.
    const confirmed = await this.prisma.booking.findUniqueOrThrow({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: bookingId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: bookingInclude,
    });
    // Chuẩn hóa số tiền Decimal và các trường quan hệ của đơn đã xác nhận.
    return this.toOwnerBooking(confirmed);
  }

  // Chỉ từ chối đơn PENDING; lưu lý do và người đổi trạng thái trong bảng lịch sử.
  async reject(ownerId: string, bookingId: string, reason: string) {
    // Đơn đặt sân đang kiểm tra hoặc giao với khoảng thời gian.
    const booking = await this.getOwnedBooking(ownerId, bookingId);
    // Chỉ cho phép xử lý đơn còn chờ duyệt; trạng thái khác sẽ bị trả 409.
    this.assertPending(booking.status);

    // Gom các thao tác bên dưới vào một giao dịch; lỗi sẽ hoàn tác các thay đổi trong giao dịch.
    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.booking.updateMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { id: bookingId, status: BookingStatus.PENDING },
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: {
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: BookingStatus.REJECTED,
          // Lý do từ chối/hủy theo cột database, được đổi tên khi trả cổng chủ.
          cancellationReason: reason,
        },
      });
      // Không cập nhật được đơn PENDING nghĩa là request khác đã xử lý trước; báo xung đột thay vì ghi đè.
      if (count === 0) throw new ConflictException('Đơn vừa được xử lý ở nơi khác');
      // Tạo một bản ghi lịch sử thay đổi trạng thái đơn trong cùng transaction; lỗi sẽ rollback cả giao dịch.
      await transaction.bookingStatusHistory.create({
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: {
          // Mã định danh của bản ghi.
          id: randomUUID(),
          // ID đơn đặt sân để liên kết hoặc xem chi tiết từ ô lịch.
          bookingId,
          // ID người thực hiện thay đổi trạng thái để lưu vết.
          changedBy: ownerId,
          // Trạng thái đơn trước khi xử lý.
          oldStatus: BookingStatus.PENDING,
          // Trạng thái đơn sau khi xử lý.
          newStatus: BookingStatus.REJECTED,
          // Lý do bảo trì hoặc chuyển trạng thái do người dùng cung cấp.
          reason,
        },
      });
    });
    // Đọc lại đơn bị từ chối để trả dữ liệu đã chuẩn hóa.
    const rejected = await this.prisma.booking.findUniqueOrThrow({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: bookingId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: bookingInclude,
    });
    // Chuẩn hóa phản hồi của đơn vừa bị từ chối.
    return this.toOwnerBooking(rejected);
  }

  // Kiểm tra sân thuộc chủ; tải đồng thời môn, độ dài khung, lưới lịch và các đơn giao khoảng ngày.
  async fieldSchedule(ownerId: string, fieldId: string, from: string, to: string) {
    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await this.ownership.getOwnedField(ownerId, fieldId);
    // Khởi chạy đồng thời các truy vấn độc lập rồi chờ toàn bộ; thứ tự kết quả ứng với thứ tự truyền vào.
    const [sportType, operatingHour, days, bookingRecords] = await Promise.all([
      this.prisma.sportType.findUniqueOrThrow({ where: { id: field.sportTypeId } }),
      this.prisma.operatingHour.findFirst({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { fieldId },
        // Quy định thứ tự của kết quả truy vấn.
        orderBy: { dayOfWeek: 'asc' },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { slotDuration: true },
      }),
      this.availability.getSchedule(fieldId, from, to, { includeBookingIds: true }),
      this.prisma.booking.findMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: vnDateMinuteToInstant(addDays(to, 1), 0) },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: vnDateMinuteToInstant(from, 0) },
        },
        // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
        include: { user: bookingInclude.user },
        // Quy định thứ tự của kết quả truy vấn.
        orderBy: { startAt: 'asc' },
      }),
    ]);
    // Danh sách đơn đã được đọc hoặc chuyển sang kiểu phản hồi.
    const bookings = bookingRecords.map((booking) => ({
      // Giữ dữ liệu đơn gốc; các thuộc tính phía sau sẽ thay thế các trường cần chuẩn hóa.
      ...booking,
      // Tổng giá trị đơn hoặc báo giá; không đồng nghĩa với số tiền đã thanh toán.
      totalPrice: Number(booking.totalPrice),
      // Lý do từ chối ở tên trường phản hồi API.
      rejectReason: booking.cancellationReason,
    }));
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      field: { id: field.id, name: field.name, sportType: sportType.name },
      // Thông tin cụm sân được chuẩn hóa cho client.
      venue: {
        // Mã định danh của bản ghi.
        id: field.venue.id,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: field.venue.name,
        // Độ dài khung đại diện mà API cụm sân trả về.
        slotMinutes: operatingHour?.slotDuration ?? 60,
      },
      days,
      // Số lượng đơn hoặc danh sách đơn tùy cấu trúc phản hồi.
      bookings,
    };
  }

  // Kiểm tra cụm thuộc chủ, tải lịch một ngày cho từng sân con và ghép thành lưới theo cụm.
  async venueSchedule(ownerId: string, venueId: string, date: string) {
    // Dữ liệu cụm sân đang được đọc, kiểm tra hoặc tạo.
    const venue = await this.ownership.getOwnedVenue(ownerId, venueId);
    // Danh sách sân con được đọc theo phạm vi truy vấn.
    const fields = await this.prisma.sportField.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { complexId: venueId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: { sportType: true, operatingHours: { take: 1, orderBy: { dayOfWeek: 'asc' } } },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { name: 'asc' },
    });
    // Danh sách lịch của từng sân con sau khi chờ tất cả tác vụ hoàn thành.
    const schedules = await Promise.all(
      fields.map(async (field) => ({
        field: {
          // Mã định danh của bản ghi.
          id: field.id,
          // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
          name: field.name,
          // Trả tên môn thể thao thay cho nguyên object quan hệ SportType.
          sportType: field.sportType.name,
          // Cờ hoạt động của sân; false vẫn giữ bản ghi và lịch sử.
          isActive: field.isActive,
        },
        day: (await this.availability.getSchedule(field.id, date, date, {
          // Cho phép phản hồi lịch chứa ID đơn để cổng chủ tra chi tiết.
          includeBookingIds: true,
        }))[0],
      })),
    );
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Thông tin cụm sân được chuẩn hóa cho client.
      venue: {
        // Mã định danh của bản ghi.
        id: venue.id,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: venue.name,
        // Lấy độ dài khung đầu tiên làm giá trị đại diện của cụm; thiếu thì dùng mặc định.
        slotMinutes: fields[0]?.operatingHours[0]?.slotDuration ?? 60,
      },
      // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
      date,
      // Danh sách sân con hoặc cấu hình lấy dữ liệu quan hệ sân con.
      fields: schedules,
    };
  }

  // Tìm đơn theo ID và quan hệ Booking -> SportField -> CourtComplex.ownerId.
  private async getOwnedBooking(ownerId: string, bookingId: string) {
    // Đơn đặt sân đang kiểm tra hoặc giao với khoảng thời gian.
    const booking = await this.prisma.booking.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: bookingId, field: { complex: { ownerId } } },
    });
    if (!booking) throw new NotFoundException('Không tìm thấy đơn đặt sân');
    return booking;
  }

  // Chặn xử lý đơn không còn PENDING; ngăn duyệt/từ chối lại một đơn đã được xử lý.
  private assertPending(status: BookingStatus) {
    // Kiểm tra trạng thái chờ duyệt trước khi thực hiện nhánh xử lý đơn.
    if (status !== BookingStatus.PENDING) {
      // Dừng thao tác và trả HTTP 409 vì dữ liệu/trạng thái hiện tại xung đột với yêu cầu.
      throw new ConflictException(`Chỉ xử lý được đơn đang chờ duyệt (hiện tại: ${status})`);
    }
  }

  // Chuyển Decimal thành number, đổi cancellationReason thành rejectReason và chuẩn hóa thông tin sân.
  private toOwnerBooking(booking: OwnerBookingRecord) {
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Giữ dữ liệu đơn gốc; các thuộc tính phía sau sẽ thay thế các trường cần chuẩn hóa.
      ...booking,
      // Tổng giá trị đơn hoặc báo giá; không đồng nghĩa với số tiền đã thanh toán.
      totalPrice: Number(booking.totalPrice),
      // Lý do từ chối ở tên trường phản hồi API.
      rejectReason: booking.cancellationReason,
      field: {
        ...booking.field,
        // Trả tên môn thể thao thay cho nguyên object quan hệ SportType.
        sportType: booking.field.sportType.name,
        // Thông tin cụm sân được chuẩn hóa cho client.
        venue: booking.field.complex,
      },
    };
  }
}
