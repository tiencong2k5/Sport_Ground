// MỤC 2 - CRUD sân con; đồng bộ môn thể thao, giờ hoạt động và giá Base rate theo schema mới.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import { ConflictException, Injectable } from '@nestjs/common';
// Nạp randomUUID để sinh khóa định danh mới.
import { randomUUID } from 'node:crypto';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { BookingStatus } from '../../generated/prisma/client';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp dịch vụ kiểm tra tài nguyên thuộc chủ đăng nhập.
import { OwnershipService } from '../common/ownership.service';
// Nạp cấu hình include và hàm chuẩn hóa dữ liệu phản hồi.
import { ownerFieldInclude, toOwnerField } from '../common/owner-response';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { CreateOwnerFieldDto, UpdateOwnerFieldDto } from './owner-field.dto';

// Giờ mở mặc định 06:00, tính bằng phút.
const defaultOpen = 6 * 60;
// Giờ đóng mặc định 22:00, tính bằng phút.
const defaultClose = 22 * 60;

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class OwnerFieldsService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(
    // Dependency truy cập database bằng Prisma.
    private readonly prisma: PrismaService,
    // Dependency kiểm tra quyền sở hữu cụm/sân.
    private readonly ownership: OwnershipService,
  ) {}

  // Chỉ lấy sân trong cụm thuộc chủ đăng nhập; kèm quan hệ và chuẩn hóa từng sân trước khi trả.
  async findByVenue(ownerId: string, venueId: string) {
    // Dừng với lỗi 404 nếu cụm không tồn tại hoặc không thuộc chủ đăng nhập; không tin ID do client gửi một mình.
    await this.ownership.getOwnedVenue(ownerId, venueId);
    // Danh sách sân con được đọc theo phạm vi truy vấn.
    const fields = await this.prisma.sportField.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { complexId: venueId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: ownerFieldInclude,
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { name: 'asc' },
    });
    // Chuyển từng sân từ cấu trúc Prisma sang cấu trúc API bằng map.
    return fields.map(toOwnerField);
  }

  // Kiểm tra sở hữu rồi lấy sân kèm môn, giá, giờ và thông tin cụm sân cho trang chi tiết.
  async findOne(ownerId: string, fieldId: string) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await this.prisma.sportField.findUniqueOrThrow({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: fieldId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: ownerFieldInclude,
    });
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Trải dữ liệu sân đã chuẩn hóa vào object chi tiết, sau đó bổ sung cụm sân.
      ...toOwnerField(field),
      // Thông tin cụm sân được chuẩn hóa cho client.
      venue: {
        // Mã định danh của bản ghi.
        id: field.complex.id,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: field.complex.name,
        // Địa chỉ của cụm sân hoặc hồ sơ kinh doanh.
        address: field.complex.address,
        // Quận/huyện; API có thể thay giá trị thiếu bằng chuỗi rỗng.
        district: field.complex.district ?? '',
        // Tên tỉnh/thành ở API, được ánh xạ từ/to province trong database.
        city: field.complex.province ?? '',
        // Số điện thoại liên hệ.
        phone: field.complex.phone,
        // Mô tả bổ sung của bản ghi.
        description: field.complex.description,
        // Phản hồi này đặt ảnh cụm là mảng rỗng; không đọc ảnh từ database ở dòng này.
        imageUrls: [],
        // Chuyển trạng thái chuỗi ACTIVE/INACTIVE của cụm thành boolean cho client.
        isActive: field.complex.status === 'ACTIVE',
        // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
        status: field.complex.status,
      },
    };
  }

  // Kiểm tra sở hữu/trùng tên; trong transaction tìm hoặc tạo SportType, tạo sân, bảy ngày hoạt động và Base rate.
  async create(ownerId: string, venueId: string, input: CreateOwnerFieldDto) {
    // Dừng với lỗi 404 nếu cụm không tồn tại hoặc không thuộc chủ đăng nhập; không tin ID do client gửi một mình.
    await this.ownership.getOwnedVenue(ownerId, venueId);
    // Kiểm tra tên sân chưa tồn tại trong cụm trước khi tạo; lỗi trùng tên sẽ trả HTTP 409.
    await this.assertUniqueName(venueId, input.name);

    // Transaction trả ID sân sau khi tạo môn/sân/giờ/giá thành công; lỗi ở trong sẽ rollback các thay đổi của giao dịch.
    const fieldId = await this.prisma.$transaction(async (transaction) => {
      // Bản ghi môn thể thao; upsert dùng lại môn đã tồn tại hoặc tạo môn mới.
      const sportType = await transaction.sportType.upsert({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { name: input.sportType.trim() },
        // Nhánh cập nhật của upsert; object rỗng giữ nguyên bản ghi đã tồn tại.
        update: {},
        // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
        create: {
          // Mã định danh của bản ghi.
          id: randomUUID(),
          // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
          name: input.sportType.trim(),
          // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
          status: 'ACTIVE',
        },
      });
      // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
      const field = await transaction.sportField.create({
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data: {
          // Khóa ngoại liên kết sân con với CourtComplex.
          complexId: venueId,
          // Khóa ngoại trỏ tới môn thể thao trong SportType.
          sportTypeId: sportType.id,
          // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
          name: input.name,
          // Tạo mã từ tên viết hoa, thay ký tự ngoài A-Z/0-9 bằng dấu gạch và thêm tám ký tự UUID.
          code: `${input.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-')}-${randomUUID().slice(0, 8)}`,
          // Mô tả bổ sung của bản ghi.
          description: input.description,
          // Các bản ghi giờ hoạt động theo từng ngày của sân con.
          operatingHours: {
            // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
            create: Array.from({ length: 7 }, (_, dayOfWeek) => ({
              // Mã định danh của bản ghi.
              id: randomUUID(),
              // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
              dayOfWeek,
              // Giờ mở cửa trong cột TIME, dựng bằng Date có giờ UTC.
              openTime: this.minuteToTime(defaultOpen),
              // Giờ đóng cửa trong cột TIME.
              closeTime: this.minuteToTime(defaultClose),
              // Độ dài một ô lịch, tính bằng phút, lưu theo bản ghi OperatingHour.
              slotDuration: input.slotDuration ?? 60,
            })),
          },
          // Các quy tắc giá của sân con.
          pricingRules: {
            // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
            create: {
              // Mã định danh của bản ghi.
              id: randomUUID(),
              // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
              name: 'Base rate',
              // Giờ bắt đầu của quy tắc giá, lưu trong cột TIME.
              startTime: this.minuteToTime(0),
              // Giờ kết thúc quy tắc; bộ tính giá quy ước 00:00 kết thúc là 24:00.
              endTime: this.minuteToTime(24 * 60),
              // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
              pricePerHour: input.pricePerHour,
            },
          },
        },
      });
      // Trả ID từ callback transaction để bên ngoài đọc lại dữ liệu chi tiết sau khi commit.
      return field.id;
    });
    // Đọc lại sân sau transaction, chuẩn hóa cùng một cấu trúc như API chi tiết.
    return this.findOne(ownerId, fieldId);
  }

  // Cập nhật các trường được gửi; đồng bộ SportType, slotDuration và Base rate trong cùng transaction.
  async update(ownerId: string, fieldId: string, input: UpdateOwnerFieldDto) {
    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await this.ownership.getOwnedField(ownerId, fieldId);
    // Chỉ kiểm tra tên mới khi tên được gửi và khác tên sân đang có.
    if (input.name && input.name !== field.name) {
      // Kiểm tra tên mới trong cụm, loại ID sân đang sửa để không so trùng với chính nó.
      await this.assertUniqueName(field.complexId, input.name, fieldId);
    }

    // ID sân vừa cập nhật xong transaction, dùng đọc lại dữ liệu chi tiết.
    const updatedFieldId = await this.prisma.$transaction(async (transaction) => {
      // Object chỉ chứa các trường cần ghi; điều kiện !== undefined giữ được cả false và 0 hợp lệ.
      const data: {
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name?: string;
        // Mô tả bổ sung của bản ghi.
        description?: string;
        // Cờ hoạt động của sân; false vẫn giữ bản ghi và lịch sử.
        isActive?: boolean;
        // Khóa ngoại trỏ tới môn thể thao trong SportType.
        sportTypeId?: string;
      } = {
        // Chỉ đưa trường có gửi lên vào dữ liệu PATCH, không ghi đè trường bị bỏ qua.
        ...(input.name !== undefined ? { name: input.name } : {}),
        // Chỉ đưa trường có gửi lên vào dữ liệu PATCH, không ghi đè trường bị bỏ qua.
        ...(input.description !== undefined ? { description: input.description } : {}),
        // Chỉ ghi trạng thái khi được gửi; kiểm tra undefined để vẫn cập nhật được false.
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      };
      // Nếu yêu cầu đổi môn thì tìm/tạo SportType rồi cập nhật sportTypeId.
      if (input.sportType !== undefined) {
        // Bản ghi môn thể thao; upsert dùng lại môn đã tồn tại hoặc tạo môn mới.
        const sportType = await transaction.sportType.upsert({
          // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
          where: { name: input.sportType.trim() },
          // Nhánh cập nhật của upsert; object rỗng giữ nguyên bản ghi đã tồn tại.
          update: {},
          // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
          create: {
            // Mã định danh của bản ghi.
            id: randomUUID(),
            // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
            name: input.sportType.trim(),
            // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
            status: 'ACTIVE',
          },
        });
        // Đổi khóa ngoại của sân sang môn vừa tìm/tạo; không đổi môn của những sân khác.
        data.sportTypeId = sportType.id;
      }

      // Bản ghi sau khi cập nhật thành công.
      const updated = await transaction.sportField.update({
        // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
        where: { id: fieldId },
        // Các giá trị sẽ được ghi vào database trong thao tác này.
        data,
      });
      // Chỉ đổi độ dài khung khi request có gửi trường này; áp dụng cho các ngày hiện có của sân.
      if (input.slotDuration !== undefined) {
        // Cập nhật các bản ghi phù hợp giờ hoạt động trong cùng transaction; lỗi sẽ rollback cả giao dịch.
        await transaction.operatingHour.updateMany({
          // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
          where: { fieldId },
          // Các giá trị sẽ được ghi vào database trong thao tác này.
          data: { slotDuration: input.slotDuration },
        });
      }
      // Chỉ cập nhật giá mặc định khi request gửi giá; giá 0 vẫn được chấp nhận.
      if (input.pricePerHour !== undefined) {
        // Tìm quy tắc Base rate không giới hạn thứ để cập nhật giá mặc định.
        const baseRule = await transaction.pricingRule.findFirst({
          // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
          where: { fieldId, name: 'Base rate', dayOfWeek: null },
        });
        // Có quy tắc Base rate thì sửa giá của chính bản ghi đó; nhánh else sẽ tạo mới.
        if (baseRule) {
          // Cập nhật một bản ghi quy tắc giá trong cùng transaction; lỗi sẽ rollback cả giao dịch.
          await transaction.pricingRule.update({
            // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
            where: { id: baseRule.id },
            // Các giá trị sẽ được ghi vào database trong thao tác này.
            data: { pricePerHour: input.pricePerHour },
          });
        } else {
          // Tạo một bản ghi quy tắc giá trong cùng transaction; lỗi sẽ rollback cả giao dịch.
          await transaction.pricingRule.create({
            // Các giá trị sẽ được ghi vào database trong thao tác này.
            data: {
              // Mã định danh của bản ghi.
              id: randomUUID(),
              // ID sân con cần truy vấn hoặc liên kết.
              fieldId,
              // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
              name: 'Base rate',
              // Giờ bắt đầu của quy tắc giá, lưu trong cột TIME.
              startTime: this.minuteToTime(0),
              // Giờ kết thúc quy tắc; bộ tính giá quy ước 00:00 kết thúc là 24:00.
              endTime: this.minuteToTime(24 * 60),
              // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
              pricePerHour: input.pricePerHour,
            },
          });
        }
      }
      // Trả ID từ callback transaction để bên ngoài đọc lại dữ liệu chi tiết sau khi commit.
      return updated.id;
    });
    // Trả phiên bản sân mới nhất sau khi cập nhật cả giá và giờ trong transaction.
    return this.findOne(ownerId, updatedFieldId);
  }

  // Chặn nếu sân còn đơn PENDING/CONFIRMED chưa kết thúc, sau đó chỉ đặt isActive=false; không xóa bản ghi.
  async remove(ownerId: string, fieldId: string) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    // Số đơn PENDING/CONFIRMED chưa kết thúc; bao gồm cả đơn đang diễn ra.
    const upcoming = await this.prisma.booking.count({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: {
        // ID sân con cần truy vấn hoặc liên kết.
        fieldId,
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
        `Sân còn ${upcoming} đơn sắp tới, hãy xử lý trước khi xóa`,
      );
    }
    await this.prisma.sportField.update({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: fieldId },
      // Các giá trị sẽ được ghi vào database trong thao tác này.
      data: { isActive: false },
    });
    // Báo chỉ ngừng hoạt động, không xóa bản ghi để giữ các liên kết/lịch sử.
    return { deleted: false, deactivated: true };
  }

  // Tìm tên sân không phân biệt hoa/thường trong cùng cụm; khi sửa thì bỏ qua ID của chính sân đang sửa.
  private async assertUniqueName(complexId: string, name: string, exceptId?: string) {
    // Kết quả kiểm tra tên sân trùng trong cùng cụm, không phân biệt chữ hoa/thường.
    const duplicate = await this.prisma.sportField.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: {
        // Khóa ngoại liên kết sân con với CourtComplex.
        complexId,
        // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
        name: { equals: name, mode: 'insensitive' },
        // Khi sửa tên, loại chính sân đang sửa khỏi phép tìm trùng.
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
      select: { id: true },
    });
    // Đã có sân trùng tên trong cùng cụm thì trả 409 trước khi ghi.
    if (duplicate) {
      // Dừng thao tác và trả HTTP 409 vì dữ liệu/trạng thái hiện tại xung đột với yêu cầu.
      throw new ConflictException(`Cụm sân đã có sân tên "${name}"`);
    }
  }

  // Đổi số phút thành Date ở UTC cho cột TIME; dùng mốc nền cố định thay vì giờ địa phương của máy.
  private minuteToTime(minute: number) {
    // Ngày đang xét theo dạng YYYY-MM-DD, hoặc Date trung gian khi đổi giờ.
    const date = new Date(0);
    // Gán giờ/phút bằng UTC; Math.floor lấy giờ, phép % lấy phút lẻ, giây và mili giây đặt bằng 0.
    date.setUTCHours(Math.floor(minute / 60), minute % 60, 0, 0);
    return date;
  }
}
