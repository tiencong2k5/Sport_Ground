// MỤC 2 - Giới hạn tài nguyên theo chủ đăng nhập; trả 404 nếu không tìm thấy trong phạm vi sở hữu.
// Nạp decorator và lớp lỗi HTTP của NestJS.
import { Injectable, NotFoundException } from '@nestjs/common';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Kiểm tra tài nguyên thuộc về chủ sân đang đăng nhập.
 * Trả 404 (thay vì 403) để không lộ sự tồn tại của sân người khác.
 */
// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class OwnershipService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(private readonly prisma: PrismaService) {}

  async getOwnedVenue(ownerId: string, venueId: string) {
    // Dữ liệu cụm sân đang được đọc, kiểm tra hoặc tạo.
    const venue = await this.prisma.courtComplex.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: venueId, ownerId },
    });
    if (!venue) throw new NotFoundException('Không tìm thấy cụm sân');
    return venue;
  }

  async getOwnedField(ownerId: string, fieldId: string) {
    // Dữ liệu sân con đang được truy vấn, tạo hoặc xử lý.
    const field = await this.prisma.sportField.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: fieldId, complex: { ownerId } },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: { complex: true },
    });
    // Không tìm được sân trong phạm vi sở hữu thì trả 404, không lộ sân của chủ khác.
    if (!field || !field.complex) {
      // Dừng và trả HTTP 404 nếu không tìm được tài nguyên phù hợp.
      throw new NotFoundException('Không tìm thấy sân');
    }
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return { ...field, venue: field.complex };
  }
}
