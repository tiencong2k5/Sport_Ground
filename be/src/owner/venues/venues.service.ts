// MỤC 2 - Quản lý CourtComplex và chuyển về dạng venue; giờ chung được áp dụng xuống các sân con.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Lỗi HTTP 400 cho dữ liệu hoặc khoảng thời gian không hợp lệ.
  BadRequestException,
  // Lỗi HTTP 409 khi thao tác xung đột với dữ liệu/trạng thái hiện tại.
  ConflictException,
  // Cho NestJS quản lý lớp này như một provider có thể inject.
  Injectable,
} from '@nestjs/common';
// Nạp randomUUID để sinh khóa định danh mới.
import { randomUUID } from 'node:crypto';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { BookingStatus, Prisma } from '../../generated/prisma/client';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp dịch vụ kiểm tra tài nguyên thuộc chủ đăng nhập.
import { OwnershipService } from '../common/ownership.service';
// Nạp các hàm chuyển đổi ngày/giờ Việt Nam.
import { formatMinute } from '../common/vn-time';
// Nạp cấu hình include và hàm chuẩn hóa dữ liệu phản hồi.
import {
  ownerFieldInclude,
  OwnerFieldRecord,
  toOperatingHours,
  toOwnerField,
} from '../common/owner-response';
// Nạp DTO kiểm tra đầu vào của chức năng.
import {
  CreateVenueDto,
  OperatingHourDto,
  SetOperatingHoursDto,
  UpdateVenueDto,
} from './venue.dto';

// Giờ mở mặc định 06:00, biểu diễn bằng phút từ 00:00.
const DEFAULT_OPEN = 6 * 60;
// Giờ đóng mặc định 22:00, biểu diễn bằng phút từ 00:00.
const DEFAULT_CLOSE = 22 * 60;
// Độ dài khung mặc định khi chưa có cấu hình ở sân đầu tiên.
const DEFAULT_SLOT_MINUTES = 60;
// Bước giờ hợp lệ là 30 phút; dùng phép chia lấy dư để kiểm tra.
const TIME_STEP = 30;
// Cấu hình lấy cụm sân kèm các sân con đã có quan hệ và số lượng sân.
const venueInclude = {
  // Danh sách sân con hoặc cấu hình lấy dữ liệu quan hệ sân con.
  fields: {
    // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
    include: ownerFieldInclude,
    // Quy định thứ tự của kết quả truy vấn.
    orderBy: { name: 'asc' as const },
  },
  // Số lượng bản ghi liên quan đã được Prisma truy vấn kèm theo.
  _count: { select: { fields: true } },
} satisfies Prisma.CourtComplexInclude;

// Suy ra kiểu bản ghi Prisma kèm đúng các quan hệ đã include, tránh tự khai báo sai cấu trúc.
type VenueRecord = Prisma.CourtComplexGetPayload<{ include: typeof venueInclude }>;

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class VenuesService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(
    // Dependency truy cập database bằng Prisma.
    private readonly prisma: PrismaService,
    // Dependency kiểm tra quyền sở hữu cụm/sân.
    private readonly ownership: OwnershipService,
  ) {}

  // Lấy tất cả cụm sân của chủ đăng nhập, mới nhất trước, rồi chuyển sang dạng phản hồi venue.
  async findMine(ownerId: string) {
    // Danh sách cụm sân thuộc chủ đang đăng nhập.
    const venues = await this.prisma.courtComplex.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { ownerId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: venueInclude,
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { createdAt: 'desc' },
    });
    // Chuẩn hóa từng cụm trong danh sách, không sửa dữ liệu database.
    return venues.map((venue) => this.toVenue(venue));
  }

  // Kiểm tra sở hữu trước, đọc cụm sân kèm sân con và chuyển dữ liệu cho API.
  async findOne(ownerId: string, venueId: string) {
    // Dừng với lỗi 404 nếu cụm không tồn tại hoặc không thuộc chủ đăng nhập; không tin ID do client gửi một mình.
    await this.ownership.getOwnedVenue(ownerId, venueId);
    // Dữ liệu cụm sân đang được đọc, kiểm tra hoặc tạo.
    const venue = await this.prisma.courtComplex.findUniqueOrThrow({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: venueId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: venueInclude,
    });
    // Chuẩn hóa tên trường, trạng thái và giờ đại diện trước khi trả cụm sân.
    return this.toVenue(venue);
  }

  // Tạo CourtComplex ACTIVE với ID và thời điểm mới; chưa tạo sân con hoặc ghi giờ hoạt động ở bước này.
  async create(ownerId: string, input: CreateVenueDto) {
    // Chụp thời điểm hiện tại của máy chủ để so sánh hạn hoặc ghi dấu thời gian.
    const now = new Date();
    // Dữ liệu cụm sân đang được đọc, kiểm tra hoặc tạo.
    const venue = await this.prisma.courtComplex.create({
      // Các giá trị sẽ được ghi vào database trong thao tác này.
      data: {
        // Mã định danh của bản ghi.
        id: randomUUID(),
        // ID chủ sân đang đăng nhập hoặc sở hữu cụm sân.
        ownerId,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: input.name,
        // Địa chỉ của cụm sân hoặc hồ sơ kinh doanh.
        address: input.address,
        // Quận/huyện; API có thể thay giá trị thiếu bằng chuỗi rỗng.
        district: input.district,
        // Tỉnh/thành theo tên cột của schema CourtComplex.
        province: input.city,
        // Số điện thoại liên hệ.
        phone: input.phone,
        // Mô tả bổ sung của bản ghi.
        description: input.description,
        // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
        status: 'ACTIVE',
        // Thời điểm tạo bản ghi hoặc giá trị tương ứng được trả về API.
        createdAt: now,
        // Thời điểm cập nhật bản ghi.
        updatedAt: now,
      },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: venueInclude,
    });
    // Chuẩn hóa tên trường, trạng thái và giờ đại diện trước khi trả cụm sân.
    return this.toVenue(venue);
  }

  // Kiểm tra sở hữu; đổi city thành province và isActive thành trạng thái chuỗi trước khi cập nhật.
  async update(ownerId: string, venueId: string, input: UpdateVenueDto) {
    // Dừng với lỗi 404 nếu cụm không tồn tại hoặc không thuộc chủ đăng nhập; không tin ID do client gửi một mình.
    await this.ownership.getOwnedVenue(ownerId, venueId);
    const { city, isActive, ...data } = input;
    await this.prisma.courtComplex.update({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: venueId },
      // Các giá trị sẽ được ghi vào database trong thao tác này.
      data: {
        ...data,
        // Đổi tên city của API sang cột province trước khi lưu.
        ...(city !== undefined ? { province: city } : {}),
        // Chỉ ghi trạng thái khi được gửi; kiểm tra undefined để vẫn cập nhật được false.
        ...(isActive !== undefined ? { status: isActive ? 'ACTIVE' : 'INACTIVE' } : {}),
      },
    });
    // Đọc lại cụm cùng quan hệ rồi chuyển thành cấu trúc venue cho client.
    return this.findOne(ownerId, venueId);
  }

  // Yêu cầu đủ bảy thứ; thay lịch hoạt động cho mọi sân con trong cụm bằng một transaction.
  async setHours(ownerId: string, venueId: string, input: SetOperatingHoursDto) {
    // Dừng với lỗi 404 nếu cụm không tồn tại hoặc không thuộc chủ đăng nhập; không tin ID do client gửi một mình.
    await this.ownership.getOwnedVenue(ownerId, venueId);
    // Danh sách ngày hoặc tập các thứ; Set loại phần tử trùng để kiểm tra đủ bảy thứ.
    const days = new Set(input.days.map((day) => day.dayOfWeek));
    // Set phải có đủ bảy thứ khác nhau; DTO đồng thời giới hạn giá trị thứ và số phần tử.
    if (days.size !== 7) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Cần khai báo đủ 7 ngày, mỗi ngày một lần');
    }

    // Danh sách sân con được đọc theo phạm vi truy vấn.
    const fields = await this.prisma.sportField.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { complexId: venueId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: { operatingHours: { take: 1 } },
    });
    // Duyệt từng phần tử trong danh sách để kiểm tra hoặc xử lý theo cùng quy tắc.
    for (const field of fields) {
      // Kiểm tra lịch mới tương thích với độ dài khung đại diện của từng sân trước khi thay toàn bộ giờ.
      this.validateHours(input.days, field.operatingHours[0]?.slotDuration ?? DEFAULT_SLOT_MINUTES);
    }

    // Lấy các ID sân trong cụm để cập nhật hàng loạt giờ hoạt động.
    const fieldIds = fields.map(({ id }) => id);
    // Cụm chưa có sân con thì không có OperatingHour để ghi; trả danh sách rỗng.
    if (!fieldIds.length) return [];
    // Gom các thao tác bên dưới vào một giao dịch; lỗi sẽ hoàn tác các thay đổi trong giao dịch.
    await this.prisma.$transaction(async (transaction) => {
      // Xóa các bản ghi phù hợp giờ hoạt động trong cùng transaction; lỗi sẽ rollback cả giao dịch.
      await transaction.operatingHour.deleteMany({ where: { fieldId: { in: fieldIds } } });
      // Tạo nhiều bản ghi giờ hoạt động trong cùng transaction; lỗi sẽ rollback cả giao dịch.
      await transaction.operatingHour.createMany({
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: fields.flatMap((field) => {
          // Độ dài khung lấy từ cấu hình đầu tiên của sân, thiếu thì dùng mặc định.
          const slotDuration =
            field.operatingHours[0]?.slotDuration ?? DEFAULT_SLOT_MINUTES;
          return input.days.map((day) => ({
            // Mã định danh của bản ghi.
            id: randomUUID(),
            // ID sân con cần truy vấn hoặc liên kết.
            fieldId: field.id,
            // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
            dayOfWeek: day.dayOfWeek,
            // Giờ mở cửa trong cột TIME, dựng bằng Date có giờ UTC.
            openTime: this.minuteToTime(day.openMinute),
            // Giờ đóng cửa trong cột TIME.
            closeTime: this.minuteToTime(day.closeMinute),
            // Độ dài một ô lịch, tính bằng phút, lưu theo bản ghi OperatingHour.
            slotDuration,
            // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
            isClosed: day.isClosed,
          }));
        }),
      });
    });
    // ID sân đầu tiên dùng lấy cấu hình giờ đại diện sau khi lưu.
    const firstFieldId = fieldIds[0];
    // Giờ hoạt động đọc từ database hoặc cấu hình của thứ đang xét.
    const hours = await this.prisma.operatingHour.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { fieldId: firstFieldId },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: [{ fieldId: 'asc' }, { dayOfWeek: 'asc' }],
    });
    return hours.map((hour) => ({
      // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
      dayOfWeek: hour.dayOfWeek,
      // Giờ mở cửa tính bằng phút theo Việt Nam.
      openMinute: hour.openTime.getUTCHours() * 60 + hour.openTime.getUTCMinutes(),
      // Giờ đóng cửa tính bằng phút theo Việt Nam.
      closeMinute:
        hour.closeTime.getUTCHours() === 0 && hour.closeTime.getUTCMinutes() === 0
          ? 24 * 60
          : hour.closeTime.getUTCHours() * 60 + hour.closeTime.getUTCMinutes(),
      // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
      isClosed: hour.isClosed,
    }));
  }

  // Chặn nếu còn đơn PENDING/CONFIRMED chưa kết thúc; nếu được phép thì ngừng cả cụm lẫn sân con, không xóa thật.
  async remove(ownerId: string, venueId: string) {
    // Dừng với lỗi 404 nếu cụm không tồn tại hoặc không thuộc chủ đăng nhập; không tin ID do client gửi một mình.
    await this.ownership.getOwnedVenue(ownerId, venueId);
    // Số đơn PENDING/CONFIRMED chưa kết thúc; bao gồm cả đơn đang diễn ra.
    const upcoming = await this.prisma.booking.count({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: {
        field: { complexId: venueId },
        // Chỉ chọn các đơn PENDING/CONFIRMED đang chiếm lịch booking.
        status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
        // Thời điểm kết thúc; khoảng được xét theo quy ước đầu đóng, cuối mở.
        endAt: { gt: new Date() },
      },
    });
    // Chặn ngừng hoạt động khi còn đơn PENDING/CONFIRMED chưa qua giờ kết thúc.
    if (upcoming > 0) {
      // Dừng thao tác và trả HTTP 409 vì dữ liệu/trạng thái hiện tại xung đột với yêu cầu.
      throw new ConflictException(
        `Cụm sân còn ${upcoming} đơn sắp tới, hãy xử lý trước khi xóa`,
      );
    }

    // Thực hiện nhóm câu lệnh trong một giao dịch; tất cả cùng thành công hoặc cùng rollback.
    await this.prisma.$transaction([
      this.prisma.sportField.updateMany({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { complexId: venueId },
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: { isActive: false },
      }),
      this.prisma.courtComplex.update({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { id: venueId },
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: { status: 'INACTIVE', updatedAt: new Date() },
      }),
    ]);
    // Báo chỉ ngừng hoạt động, không xóa bản ghi để giữ các liên kết/lịch sử.
    return { deleted: false, deactivated: true };
  }

  // Ghép các thành phần địa chỉ có giá trị thành một chuỗi phân cách bằng dấu phẩy.
  locationOf(venue: { address: string; district: string | null; province: string | null }) {
    return [venue.address, venue.district, venue.province].filter(Boolean).join(', ');
  }

  // Đổi CourtComplex sang DTO trả về; lấy giờ và độ dài khung đại diện từ sân đầu tiên hoặc dùng mặc định khi chưa có sân.
  private toVenue(venue: VenueRecord) {
    // Chọn sân đầu tiên trong dữ liệu đã lấy làm cấu hình giờ đại diện của cụm.
    const firstField = venue.fields[0];
    // Giờ đã chuyển sang dạng phản hồi; khi chưa có sân thì toVenue dựng cấu hình mặc định trong bộ nhớ.
    const operatingHours = firstField
      ? toOperatingHours(firstField.operatingHours)
      : Array.from({ length: 7 }, (_, dayOfWeek) => ({
          // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
          dayOfWeek,
          // Giờ mở cửa tính bằng phút theo Việt Nam.
          openMinute: DEFAULT_OPEN,
          // Giờ đóng cửa tính bằng phút theo Việt Nam.
          closeMinute: DEFAULT_CLOSE,
          // Cờ ngày nghỉ; true không sinh khung giờ hoạt động.
          isClosed: false,
          // Độ dài một ô lịch, tính bằng phút, lưu theo bản ghi OperatingHour.
          slotDuration: DEFAULT_SLOT_MINUTES,
        }));
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Mã định danh của bản ghi.
      id: venue.id,
      // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
      name: venue.name,
      // Địa chỉ của cụm sân hoặc hồ sơ kinh doanh.
      address: venue.address,
      // Quận/huyện; API có thể thay giá trị thiếu bằng chuỗi rỗng.
      district: venue.district ?? '',
      // Tên tỉnh/thành ở API, được ánh xạ từ/to province trong database.
      city: venue.province ?? '',
      // Số điện thoại liên hệ.
      phone: venue.phone,
      // Mô tả bổ sung của bản ghi.
      description: venue.description,
      // Danh sách URL ảnh trả về hoặc nhận từ đầu vào.
      imageUrls: venue.imageUrls,
      // Lấy độ dài khung đầu tiên làm giá trị đại diện của cụm; thiếu thì dùng mặc định.
      slotMinutes: operatingHours[0]?.slotDuration ?? DEFAULT_SLOT_MINUTES,
      // Chuyển trạng thái chuỗi ACTIVE/INACTIVE của cụm thành boolean cho client.
      isActive: venue.status === 'ACTIVE',
      // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
      status: venue.status,
      // Danh sách giờ đã đổi về dạng số phút cho API.
      hours: operatingHours,
      // Số lượng bản ghi liên quan đã được Prisma truy vấn kèm theo.
      _count: venue._count,
      // Danh sách sân con hoặc cấu hình lấy dữ liệu quan hệ sân con.
      fields: venue.fields.map((field: OwnerFieldRecord) => toOwnerField(field)),
    };
  }

  // Đổi số phút từ 00:00 thành Date có phần giờ UTC để Prisma ghi cột TIME; 1440 phút cuộn sang 00:00 ngày kế.
  private minuteToTime(minute: number) {
    // Ngày đang xét theo dạng YYYY-MM-DD, hoặc Date trung gian khi đổi giờ.
    const date = new Date(0);
    // Gán giờ/phút bằng UTC; Math.floor lấy giờ, phép % lấy phút lẻ, giây và mili giây đặt bằng 0.
    date.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
    return date;
  }

  // Bỏ qua ngày nghỉ; kiểm tra bước 30 phút, thứ tự mở/đóng và đủ thời lượng cho ít nhất một khung.
  private validateHours(
    days: Pick<OperatingHourDto, 'dayOfWeek' | 'openMinute' | 'closeMinute' | 'isClosed'>[],
    // Độ dài khung đại diện mà API cụm sân trả về.
    slotMinutes: number,
  ) {
    // Duyệt từng phần tử trong danh sách để kiểm tra hoặc xử lý theo cùng quy tắc.
    for (const day of days) {
      // Ngày nghỉ không cần kiểm tra giờ mở/đóng; chuyển sang ngày tiếp theo.
      if (day.isClosed) continue;
      const label = `Ngày ${day.dayOfWeek}`;
      // Dùng phép chia lấy dư để bảo đảm giờ mở/đóng theo bước 30 phút.
      if (day.openMinute % TIME_STEP !== 0 || day.closeMinute % TIME_STEP !== 0) {
        // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
        throw new BadRequestException(
          `${label}: giờ mở/đóng cửa phải là bội số của ${TIME_STEP} phút`,
        );
      }
      // Giờ đóng phải lớn hơn giờ mở trong cách cấu hình một ngày hiện tại.
      if (day.closeMinute <= day.openMinute) {
        // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
        throw new BadRequestException(`${label}: giờ đóng cửa phải sau giờ mở cửa`);
      }
      // Thời gian mở cửa phải chứa được ít nhất một khung có độ dài đang cấu hình.
      if (day.closeMinute - day.openMinute < slotMinutes) {
        // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
        throw new BadRequestException(
          `${label}: thời gian mở cửa (${formatMinute(day.openMinute)}–${formatMinute(day.closeMinute)}) ngắn hơn một khung giờ ${slotMinutes} phút`,
        );
      }
    }
  }
}
