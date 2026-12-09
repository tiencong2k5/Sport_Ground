// MỤC 2 - Sinh lịch theo giờ hoạt động từng sân; kiểm tra giờ đặt, bảo trì, booking và giữ chỗ đang hiệu lực.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Lỗi HTTP 400 cho dữ liệu hoặc khoảng thời gian không hợp lệ.
  BadRequestException,
  // Cho NestJS quản lý lớp này như một provider có thể inject.
  Injectable,
  // Lỗi HTTP 404 khi không có tài nguyên trong phạm vi được phép.
  NotFoundException,
} from '@nestjs/common';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { BookingStatus, HoldStatus, Prisma } from '../../generated/prisma/client';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import {
  addDays,
  dayOfWeekOf,
  formatMinute,
  isValidDateString,
  toVnParts,
  vnDateMinuteToInstant,
} from '../common/vn-time';
// Nạp {   calculatePrice,   timeRangeEndMinute,   timeToMinute, } từ ../pricing/price-calculator để dùng trong file này.
import {
  calculatePrice,
  timeRangeEndMinute,
  timeToMinute,
} from '../pricing/price-calculator';

// Chỉ đơn PENDING và CONFIRMED chiếm lịch booking; giữ chỗ được đọc riêng từ BookingHold.
export const ACTIVE_BOOKING_STATUSES = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
];

// Khai báo kiểu SlotStatus dùng khi trao đổi dữ liệu trong mục 2.
export type SlotStatus = 'available' | 'pending' | 'booked' | 'blocked' | 'held' | 'past';

// Mô tả cấu trúc Slot để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface Slot {
  // Thời điểm bắt đầu của khoảng thời gian.
  startAt: string;
  // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
  endAt: string;
  // Mốc bắt đầu tính bằng số phút từ 00:00.
  startMinute: number;
  // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
  endMinute: number;
  // Nhãn giờ hiển thị cho người dùng.
  label: string;
  // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
  status: SlotStatus;
  // Giá của một ô lịch; null nếu không có giá phù hợp.
  price: number | null;
  // ID đơn đặt sân để liên kết hoặc xem chi tiết từ ô lịch.
  bookingId?: string;
  // ID lịch khóa bảo trì.
  blockId?: string;
  // Lý do khóa đi kèm ô bảo trì.
  blockReason?: string | null;
}

// Mô tả cấu trúc DaySchedule để TypeScript kiểm tra cách dùng dữ liệu; không tạo bảng hoặc kiểm tra runtime.
export interface DaySchedule {
  // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
  date: string;
  // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
  dayOfWeek: number;
  // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
  isClosed: boolean;
  // Giờ mở cửa tính bằng phút theo Việt Nam.
  openMinute: number | null;
  // Giờ đóng cửa tính bằng phút theo Việt Nam.
  closeMinute: number | null;
  // Các ô lịch của ngày sau khi chia khung và gắn trạng thái.
  slots: Slot[];
}

// Giới hạn xem lịch tối đa 31 ngày mỗi lần gọi.
const MAX_RANGE_DAYS = 31;
// Cho phép dùng PrismaService bình thường hoặc client của transaction để các bước kiểm tra dùng cùng giao dịch.
type Db = PrismaService | Prisma.TransactionClient;

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class AvailabilityService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly prisma: PrismaService) {}

  // Kiểm tra khoảng ngày tối đa 31 ngày, lấy booking/block/hold rồi sinh các ô lịch và giá cho mỗi ngày.
  async getSchedule(
    // ID sân con cần truy vấn hoặc liên kết.
    fieldId: string,
    // Ngày bắt đầu của bộ lọc; thường lấy từ 00:00 giờ Việt Nam.
    from: string,
    // Ngày cuối bộ lọc; truy vấn dùng 00:00 ngày kế để bao trọn ngày cuối.
    to: string,
    options: { includeBookingIds?: boolean } = {},
  ): Promise<DaySchedule[]> {
    // Kiểm tra ngày tồn tại và thứ tự khoảng ngày trước khi truy vấn hoặc sinh lịch.
    if (!isValidDateString(from) || !isValidDateString(to) || to < from) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Khoảng ngày không hợp lệ');
    }
    // Danh sách ngày cần dựng lịch, tính cả from và to.
    const dates: string[] = [];
    // Duyệt từng ngày và tính cả ngày cuối; giới hạn số phần tử để tránh vòng lặp quá lớn.
    for (let date = from; date <= to; date = addDays(date, 1)) {
      // Thêm phần tử vừa xử lý vào danh sách kết quả, giữ nguyên thứ tự duyệt.
      dates.push(date);
      // Dừng nếu số ngày xem lịch vượt giới hạn để tránh truy vấn quá lớn.
      if (dates.length > MAX_RANGE_DAYS) {
        // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
        throw new BadRequestException(`Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày một lần`);
      }
    }

    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await this.prisma.sportField.findUnique({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: fieldId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: {
        // Quan hệ tới cụm sân để kiểm tra chủ sở hữu hoặc đọc thông tin địa điểm.
        complex: true,
        // Các bản ghi giờ hoạt động theo từng ngày của sân con.
        operatingHours: true,
        // Các quy tắc giá của sân con.
        pricingRules: true,
      },
    });
    // Không tìm thấy dữ liệu sân cần xử lý thì dừng bằng lỗi nghiệp vụ.
    if (!field || !field.complex) throw new NotFoundException('Không tìm thấy sân');

    // Mốc 00:00 của ngày bắt đầu theo giờ Việt Nam, chuyển sang UTC.
    const rangeStart = vnDateMinuteToInstant(from, 0);
    // Mốc 00:00 của ngày sau ngày cuối, dùng điều kiện nhỏ hơn để bao trọn ngày cuối.
    const rangeEnd = vnDateMinuteToInstant(addDays(to, 1), 0);
    // Khởi chạy đồng thời các truy vấn độc lập rồi chờ toàn bộ; thứ tự kết quả ứng với thứ tự truyền vào.
    const [bookings, blocks, holds] = await Promise.all([
      this.prisma.booking.findMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: { in: ACTIVE_BOOKING_STATUSES },
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: rangeEnd },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: rangeStart },
        },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { id: true, startAt: true, endAt: true, status: true },
      }),
      this.prisma.courtBlock.findMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: 'ACTIVE',
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: rangeEnd },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: rangeStart },
        },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { id: true, startAt: true, endAt: true, reason: true },
      }),
      this.prisma.bookingHold.findMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: HoldStatus.ACTIVE,
          // Mốc hết hạn giữ chỗ; chỉ chỗ giữ còn hạn mới chiếm lịch.
          expiresAt: { gt: new Date() },
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: rangeEnd },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: rangeStart },
        },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { id: true, startAt: true, endAt: true },
      }),
    ]);

    // Chụp thời điểm hiện tại của máy chủ để so sánh hạn hoặc ghi dấu thời gian.
    const now = new Date();
    return dates.map((date) => {
      // Xác định thứ của ngày đang xử lý để chọn giờ hoạt động và quy tắc giá.
      const dayOfWeek = dayOfWeekOf(date);
      // Giờ hoạt động đọc từ database hoặc cấu hình của thứ đang xét.
      const hours = field.operatingHours.find((item) => item.dayOfWeek === dayOfWeek);
      // Thiếu cấu hình giờ hoặc là ngày nghỉ thì không cho sử dụng khung hoạt động của ngày đó.
      if (!hours || hours.isClosed) {
        // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
        return { date, dayOfWeek, isClosed: true, openMinute: null, closeMinute: null, slots: [] };
      }
      // Đổi giờ mở cửa TIME sang số phút để sinh/kiểm tra khung.
      const openMinute = timeToMinute(hours.openTime);
      // Đổi giờ đóng cửa TIME sang số phút để giới hạn khung hoạt động.
      const closeMinute = timeToMinute(hours.closeTime);
      // Mảng tích lũy các ô lịch của một ngày.
      const slots: Slot[] = [];
      // Bắt đầu từ giờ mở, tăng theo độ dài khung; chỉ sinh ô có giờ kết thúc không vượt giờ đóng.
      for (
        let minute = openMinute;
        minute + hours.slotDuration <= closeMinute;
        minute += hours.slotDuration
      ) {
        // Chuyển/khai báo thời điểm bắt đầu để so sánh hoặc tính giá.
        const startAt = vnDateMinuteToInstant(date, minute);
        // Chuyển/khai báo thời điểm kết thúc để so sánh hoặc tính giá.
        const endAt = vnDateMinuteToInstant(date, minute + hours.slotDuration);
        // Lịch bảo trì có giao với ô/khoảng đang xét.
        const block = blocks.find((item) => item.startAt < endAt && item.endAt > startAt);
        // Đơn đặt sân đang kiểm tra hoặc giao với khoảng thời gian.
        const booking = bookings.find((item) => item.startAt < endAt && item.endAt > startAt);
        // Giữ chỗ ACTIVE chưa hết hạn giao khoảng đang xét.
        const hold = holds.find((item) => item.startAt < endAt && item.endAt > startAt);

        // Trạng thái ô: mặc định trống, sau đó ưu tiên bảo trì, booking, giữ chỗ rồi quá khứ.
        let status: SlotStatus = 'available';
        // Ưu tiên xử lý lịch bảo trì giao với khoảng đang xét.
        if (block) status = 'blocked';
        else if (booking) status = booking.status === BookingStatus.CONFIRMED ? 'booked' : 'pending';
        else if (hold) status = 'held';
        else if (startAt < now) status = 'past';

        // Thêm phần tử vừa xử lý vào danh sách kết quả, giữ nguyên thứ tự duyệt.
        slots.push({
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: startAt.toISOString(),
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: endAt.toISOString(),
          // Mốc bắt đầu tính bằng số phút từ 00:00.
          startMinute: minute,
          // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
          endMinute: minute + hours.slotDuration,
          // Nhãn giờ hiển thị cho người dùng.
          label: `${formatMinute(minute)}–${formatMinute(minute + hours.slotDuration)}`,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status,
          // Giá của một ô lịch; null nếu không có giá phù hợp.
          price: this.tryCalculatePrice(field.pricingRules, startAt, endAt),
          // Chỉ lộ bookingId khi bên gọi yêu cầu và ô không bị lịch bảo trì che lên.
          ...(options.includeBookingIds && booking && !block ? { bookingId: booking.id } : {}),
          ...(block ? { blockId: block.id, blockReason: block.reason } : {}),
        });
      }
      // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
      return {
        // Ngày lịch YYYY-MM-DD theo ngữ cảnh giờ Việt Nam.
        date,
        // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
        dayOfWeek,
        // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
        isClosed: false,
        // Giờ mở cửa tính bằng phút theo Việt Nam.
        openMinute,
        // Giờ đóng cửa tính bằng phút theo Việt Nam.
        closeMinute,
        // Các ô lịch của ngày sau khi chia khung và gắn trạng thái.
        slots,
      };
    });
  }

  // Kiểm tra sân/cụm hoạt động, ngày/giờ hợp lệ, khớp khung và không giao bảo trì/booking/hold còn hạn.
  async assertBookable(
    // ID sân con cần truy vấn hoặc liên kết.
    fieldId: string,
    // Thời điểm bắt đầu của khoảng thời gian.
    startAt: Date,
    // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
    endAt: Date,
    db: Db = this.prisma,
  ) {
    // Không chấp nhận khoảng thời gian kết thúc trước hoặc bằng lúc bắt đầu.
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    // Không cho đặt khoảng bắt đầu trong quá khứ.
    if (startAt < new Date()) throw new BadRequestException('Không thể đặt khung giờ đã qua');

    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await db.sportField.findUnique({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: fieldId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: { complex: true, operatingHours: true },
    });
    // Sân phải tồn tại và còn hoạt động; nếu không thì trả 404.
    if (!field || !field.isActive) throw new NotFoundException('Không tìm thấy sân');
    // Cụm sân ngừng hoạt động thì sân con không được nhận đặt mới.
    if (field.complex.status !== 'ACTIVE') {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Cụm sân đang ngừng hoạt động');
    }

    // Tách thời điểm bắt đầu thành ngày, thứ và phút theo giờ Việt Nam.
    const start = toVnParts(startAt);
    // Tách thời điểm kết thúc thành ngày, thứ và phút theo giờ Việt Nam.
    const end = toVnParts(endAt);
    // Mốc cuối tính bằng phút; ở hàm kiểm tra có thể dùng -1 để đánh dấu khoảng vượt ngày không hợp lệ.
    const endMinute =
      end.date === start.date ? end.minute : end.minute === 0 ? 24 * 60 : -1;
    // Chặn khoảng vượt ngày không hợp lệ; chỉ cho phép kết thúc đúng 00:00 ngày kế trong quy ước này.
    if (endMinute < 0 || (end.date !== start.date && end.date !== addDays(start.date, 1))) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Một đơn đặt chỉ được nằm trong một ngày');
    }
    // Giờ hoạt động đọc từ database hoặc cấu hình của thứ đang xét.
    const hours = field.operatingHours.find((item) => item.dayOfWeek === start.dayOfWeek);
    // Thiếu cấu hình giờ hoặc là ngày nghỉ thì không cho sử dụng khung hoạt động của ngày đó.
    if (!hours || hours.isClosed) throw new BadRequestException('Sân nghỉ vào ngày này');
    // Đổi giờ mở cửa TIME sang số phút để sinh/kiểm tra khung.
    const openMinute = timeToMinute(hours.openTime);
    // Đổi giờ đóng cửa TIME sang số phút để giới hạn khung hoạt động.
    const closeMinute = timeToMinute(hours.closeTime);
    // Chặn khoảng nằm ngoài giờ mở/đóng của sân trong ngày đó.
    if (start.minute < openMinute || endMinute > closeMinute) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(
        `Sân chỉ mở từ ${formatMinute(openMinute)} đến ${formatMinute(closeMinute)}`,
      );
    }
    // Hai đầu khoảng đặt phải trùng ranh giới khung tính từ giờ mở cửa.
    if (
      (start.minute - openMinute) % hours.slotDuration !== 0 ||
      (endMinute - openMinute) % hours.slotDuration !== 0
    ) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(`Thời gian đặt phải theo khung ${hours.slotDuration} phút`);
    }

    // Khởi chạy đồng thời các truy vấn độc lập rồi chờ toàn bộ; thứ tự kết quả ứng với thứ tự truyền vào.
    const [block, booking, hold] = await Promise.all([
      db.courtBlock.findFirst({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: 'ACTIVE',
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: endAt },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: startAt },
        },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { reason: true },
      }),
      db.booking.findFirst({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: { in: ACTIVE_BOOKING_STATUSES },
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: endAt },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: startAt },
        },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { id: true },
      }),
      db.bookingHold.findFirst({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: {
          // ID sân con cần truy vấn hoặc liên kết.
          fieldId,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: HoldStatus.ACTIVE,
          // Mốc hết hạn giữ chỗ; chỉ chỗ giữ còn hạn mới chiếm lịch.
          expiresAt: { gt: new Date() },
          // Thời điểm bắt đầu của khoảng thời gian.
          startAt: { lt: endAt },
          // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
          endAt: { gt: startAt },
        },
        // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
        select: { id: true },
      }),
    ]);
    // Ưu tiên xử lý lịch bảo trì giao với khoảng đang xét.
    if (block) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException(
        `Sân đang bảo trì trong khung giờ này${block.reason ? `: ${block.reason}` : ''}`,
      );
    }
    // Có booking hoặc giữ chỗ còn hạn giao khoảng này thì không được đặt thêm.
    if (booking || hold) throw new BadRequestException('Sân đã có lượt đặt trong khung giờ này');
  }

  // Thử tính giá từng ô; trả null nếu thiếu cấu hình giá hợp lệ, nhưng vẫn ném tiếp lỗi ngoài nghiệp vụ giá.
  private tryCalculatePrice(
    // Các quy tắc giá của sân con.
    pricingRules: {
      // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
      dayOfWeek: number | null;
      // Giờ bắt đầu của quy tắc giá, lưu trong cột TIME.
      startTime: Date;
      // Giờ kết thúc quy tắc; bộ tính giá quy ước 00:00 kết thúc là 24:00.
      endTime: Date;
      // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
      pricePerHour: Prisma.Decimal;
      // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
      name: string;
      // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
      priority: number;
      // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
      status: string;
      // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
      effectiveFrom: Date | null;
      // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
      effectiveTo: Date | null;
    }[],
    // Thời điểm bắt đầu của khoảng thời gian.
    startAt: Date,
    // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
    endAt: Date,
  ): number | null {
    // Chưa có bảng giá thì không suy ra số tiền; trả null cho ô lịch.
    if (!pricingRules.length) return null;
    // Tách khối có thể phát sinh lỗi để chuyển lỗi nghiệp vụ phù hợp và bảo đảm dọn tài nguyên nếu có finally.
    try {
      return calculatePrice(
        pricingRules.map((rule) => ({
          // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
          dayOfWeek: rule.dayOfWeek,
          // Mốc bắt đầu tính bằng số phút từ 00:00.
          startMinute: timeToMinute(rule.startTime),
          // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
          endMinute: timeRangeEndMinute(rule.endTime),
          // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
          pricePerHour: Number(rule.pricePerHour),
          // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
          name: rule.name,
          // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
          priority: rule.priority,
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: rule.status,
          // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
          effectiveFrom: rule.effectiveFrom?.toISOString().slice(0, 10) ?? null,
          // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
          effectiveTo: rule.effectiveTo?.toISOString().slice(0, 10) ?? null,
        })),
        startAt,
        endAt,
      ).totalPrice;
    } catch (error) {
      // Thiếu quy tắc giá hợp lệ là tình huống nghiệp vụ: lịch vẫn trả về nhưng giá là null.
      if (error instanceof BadRequestException) return null;
      // Ném lại lỗi chưa được xử lý để không che giấu lỗi hệ thống.
      throw error;
    }
  }
}
