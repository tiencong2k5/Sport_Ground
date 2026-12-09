// MỤC 2 - Đọc/thay bảng giá sau khi kiểm tra quyền; chuyển giờ HH:mm sang phút và gọi bộ tính giá.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import {
  // Lỗi HTTP 400 cho dữ liệu hoặc khoảng thời gian không hợp lệ.
  BadRequestException,
  // Cho NestJS quản lý lớp này như một provider có thể inject.
  Injectable,
  // Lỗi HTTP 404 khi không có tài nguyên trong phạm vi được phép.
  NotFoundException,
} from '@nestjs/common';
// Nạp randomUUID để sinh khóa định danh mới.
import { randomUUID } from 'node:crypto';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp dịch vụ kiểm tra tài nguyên thuộc chủ đăng nhập.
import { OwnershipService } from '../common/ownership.service';
// Nạp cấu hình include và hàm chuẩn hóa dữ liệu phản hồi.
import { toPriceRule } from '../common/owner-response';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { PriceRuleDto, SetPriceRulesDto } from './price-rule.dto';
// Nạp {   calculatePrice,   findPriceRuleError,   minuteToTime,   PriceQuote,   timeRangeEndMinute,   timeToMinute, } từ ./price-calculator để dùng trong file này.
import {
  calculatePrice,
  findPriceRuleError,
  minuteToTime,
  PriceQuote,
  timeRangeEndMinute,
  timeToMinute,
} from './price-calculator';

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class PricingService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(
    // Dependency truy cập database bằng Prisma.
    private readonly prisma: PrismaService,
    // Dependency kiểm tra quyền sở hữu cụm/sân.
    private readonly ownership: OwnershipService,
  ) {}

  // Kiểm tra sân thuộc chủ, lấy quy tắc theo thứ/giờ và đổi về kiểu dữ liệu API.
  async getRules(ownerId: string, fieldId: string) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    // Danh sách quy tắc giá được đọc, chuẩn hóa hoặc dùng làm dữ liệu kiểm thử.
    const rules = await this.prisma.pricingRule.findMany({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { fieldId },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return rules.map(toPriceRule);
  }

  // Chuẩn hóa và kiểm tra quy tắc; xóa bảng giá cũ và thêm bảng mới trong một transaction.
  async setRules(ownerId: string, fieldId: string, input: SetPriceRulesDto) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    // Quy tắc đầu vào sau khi đổi HH:mm sang phút và điền giá trị mặc định.
    const mappedRules = input.rules.map((rule: PriceRuleDto) => ({
      // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
      dayOfWeek: rule.dayOfWeek ?? null,
      // Mốc bắt đầu tính bằng số phút từ 00:00.
      startMinute: this.parseTime(rule.startTime),
      // Mốc kết thúc tính bằng phút; 1440 biểu diễn cuối ngày.
      endMinute: rule.endTime === '00:00' ? 24 * 60 : this.parseTime(rule.endTime),
      // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
      pricePerHour: rule.pricePerHour,
      // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
      name: rule.name,
      // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
      priority: rule.priority ?? 0,
      // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
      status: 'ACTIVE',
      // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
      effectiveFrom: rule.effectiveFrom ?? null,
      // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
      effectiveTo: rule.effectiveTo ?? null,
    }));
    // Thông báo kiểm tra không hợp lệ; nếu có thì trả lỗi trước khi ghi dữ liệu.
    const error = findPriceRuleError(mappedRules);
    // Có lỗi validation thì dừng trước khi thay đổi bảng giá trong database.
    if (error) throw new BadRequestException(error);
    // Duyệt từng phần tử trong danh sách để kiểm tra hoặc xử lý theo cùng quy tắc.
    for (const rule of mappedRules) {
      // Nếu có đủ hai đầu ngày hiệu lực thì ngày kết thúc không được trước ngày bắt đầu.
      if (rule.effectiveFrom && rule.effectiveTo && rule.effectiveFrom > rule.effectiveTo) {
        // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
        throw new BadRequestException('effectiveTo phải bằng hoặc sau effectiveFrom');
      }
    }

    // Gom các thao tác bên dưới vào một giao dịch; lỗi sẽ hoàn tác các thay đổi trong giao dịch.
    await this.prisma.$transaction(async (transaction) => {
      // Xóa bảng giá cũ của đúng sân; thao tác này ở trong transaction với bước tạo bảng giá mới.
      await transaction.pricingRule.deleteMany({ where: { fieldId } });
      // Chỉ chạy createMany khi có quy tắc mới; mảng rỗng tương ứng xóa hết bảng giá trong transaction.
      if (mappedRules.length) {
        // Tạo nhiều bản ghi quy tắc giá trong cùng transaction; lỗi sẽ rollback cả giao dịch.
        await transaction.pricingRule.createMany({
          // Các giá trị sẽ được ghi vào database trong thao tác này.
          data: mappedRules.map((rule) => ({
            // Mã định danh của bản ghi.
            id: randomUUID(),
            // ID sân con cần truy vấn hoặc liên kết.
            fieldId,
            // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
            name: rule.name,
            // Thứ trong tuần: 0=Chủ nhật, 1=Thứ Hai, ..., 6=Thứ Bảy; null ở quy tắc giá là không giới hạn thứ.
            dayOfWeek: rule.dayOfWeek,
            // Giờ bắt đầu của quy tắc giá, lưu trong cột TIME.
            startTime: minuteToTime(rule.startMinute),
            // Giờ kết thúc quy tắc; bộ tính giá quy ước 00:00 kết thúc là 24:00.
            endTime: minuteToTime(rule.endMinute),
            // Đơn giá cho một giờ; dùng Number khi cần chuyển Decimal của Prisma về số JavaScript.
            pricePerHour: rule.pricePerHour,
            // Ngày bắt đầu hiệu lực, null nghĩa là không giới hạn phía đầu.
            effectiveFrom: rule.effectiveFrom
              ? new Date(`${rule.effectiveFrom}T00:00:00.000Z`)
              : null,
            // Ngày cuối còn hiệu lực, null nghĩa là không giới hạn phía cuối.
            effectiveTo: rule.effectiveTo
              ? new Date(`${rule.effectiveTo}T00:00:00.000Z`)
              : null,
            // Độ ưu tiên quy tắc; giá trị lớn hơn được chọn trước.
            priority: rule.priority,
            // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
            status: rule.status,
          })),
        });
      }
    });
    // Đọc lại bảng giá sau khi lưu và chuyển dữ liệu sang dạng API.
    return this.getRules(ownerId, fieldId);
  }

  // Kiểm tra quyền sở hữu trước khi gọi hàm báo giá nội bộ.
  async quoteForOwner(ownerId: string, fieldId: string, startAt: Date, endAt: Date) {
    // Kiểm tra quyền qua SportField -> CourtComplex.ownerId trước khi đọc hoặc sửa sân.
    await this.ownership.getOwnedField(ownerId, fieldId);
    // Gọi bộ báo giá nội bộ sau khi hàm bên ngoài đã kiểm tra quyền sở hữu.
    return this.quote(fieldId, startAt, endAt);
  }

  // Đọc quy tắc của sân và tính tiền; hàm nội bộ này không tự kiểm tra quyền hoặc đảm bảo sân còn trống.
  async quote(fieldId: string, startAt: Date, endAt: Date): Promise<PriceQuote> {
    // Không chấp nhận khoảng thời gian kết thúc trước hoặc bằng lúc bắt đầu.
    if (endAt <= startAt) throw new BadRequestException('endAt phải sau startAt');
    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await this.prisma.sportField.findUnique({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: fieldId },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: { pricingRules: true },
    });
    // Không tìm thấy dữ liệu sân cần xử lý thì dừng bằng lỗi nghiệp vụ.
    if (!field) throw new NotFoundException('Không tìm thấy sân');
    // Danh sách quy tắc giá được đọc, chuẩn hóa hoặc dùng làm dữ liệu kiểm thử.
    const rules = field.pricingRules.map((rule) => ({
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
    }));
    // Tính tiền bằng hàm thuần từ quy tắc đã chuẩn hóa, không ghi booking ở bước này.
    return calculatePrice(rules, startAt, endAt);
  }

  // Tách chuỗi HH:mm, đổi giờ và phút sang tổng số phút tính từ 00:00.
  private parseTime(value: string) {
    // Tách chuỗi thành các thành phần ngày/giờ rồi đổi từng phần thành số bằng map(Number).
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  }
}
