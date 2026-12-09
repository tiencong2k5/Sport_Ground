// MỤC 2 - Tạo User, gán Role qua UserRole và tạo OwnerApplication trong transaction; đọc/sửa hồ sơ mới nhất.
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
// Nạp bcrypt để băm mật khẩu trước khi lưu.
import * as bcrypt from 'bcrypt';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { Prisma } from '../../generated/prisma/client';
// Nạp { AuthService } từ ../../auth/auth.service để dùng trong file này.
import { AuthService } from '../../auth/auth.service';
// Nạp dịch vụ dùng chung để truy vấn PostgreSQL bằng Prisma.
import { PrismaService } from '../../prisma/prisma.service';
// Nạp DTO kiểm tra đầu vào của chức năng.
import { OwnerBusinessDto, RegisterOwnerDto } from './owner-registration.dto';

// Đăng ký lớp có thể được NestJS tạo và inject thông qua hệ thống provider.
@Injectable()
export class OwnerRegistrationService {
  // NestJS inject các dependency qua constructor; không cần tự new service trong từng hàm.
  constructor(
    // Dependency truy cập database bằng Prisma.
    private readonly prisma: PrismaService,
    // Dependency đăng nhập và tạo phiên xác thực dùng chung.
    private readonly auth: AuthService,
  ) {}

  /** Tạo tài khoản chủ sân ở trạng thái chờ duyệt và trả về phiên đăng nhập. */
  // Băm mật khẩu; tạo vai trò, tài khoản và hồ sơ trong transaction, sau đó dùng AuthService để đăng nhập.
  async register(input: RegisterOwnerDto) {
    // Kiểm tra giới hạn 72 byte UTF-8 của bcrypt; số ký tự và số byte có thể khác nhau.
    if (Buffer.byteLength(input.password, 'utf8') > 72) {
      // Dừng và trả HTTP 400 với thông báo dữ liệu/nghiệp vụ không hợp lệ.
      throw new BadRequestException('Mật khẩu không được vượt quá 72 byte');
    }
    // Chuẩn hóa/lấy email để đăng ký, đăng nhập hoặc tìm tài khoản trong script.
    const email = input.email.trim().toLowerCase();
    // Băm mật khẩu bằng bcrypt với cost 12 trước khi lưu.
    const passwordHash = await bcrypt.hash(input.password, 12);

    // Tách khối có thể phát sinh lỗi để chuyển lỗi nghiệp vụ phù hợp và bảo đảm dọn tài nguyên nếu có finally.
    try {
      // Gom các thao tác bên dưới vào một giao dịch; lỗi sẽ hoàn tác các thay đổi trong giao dịch.
      await this.prisma.$transaction(async (transaction) => {
        // Tìm hoặc tạo vai trò OWNER trước khi gán cho tài khoản.
        const role = await transaction.role.upsert({
          // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
          where: { name: 'OWNER' },
          // Nhánh cập nhật của upsert; object rỗng giữ nguyên bản ghi đã tồn tại.
          update: {},
          // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
          create: {
            // Mã định danh của bản ghi.
            id: randomUUID(),
            // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
            name: 'OWNER',
            // Mô tả bổ sung của bản ghi.
            description: 'Chủ sân',
          },
        });

        // Tạo một bản ghi user trong cùng transaction; lỗi sẽ rollback cả giao dịch.
        await transaction.user.create({
          // Các giá trị sẽ được ghi vào database trong thao tác này.
          data: {
            // Mã định danh của bản ghi.
            id: randomUUID(),
            // Email được dùng để tìm hoặc đăng nhập tài khoản.
            email,
            // Tên của sân, cụm sân, môn thể thao hoặc quy tắc đang xử lý.
            name: input.name.trim(),
            // Số điện thoại liên hệ.
            phone: input.phone,
            // Bản băm bcrypt của mật khẩu, dùng để xác thực khi đăng nhập.
            passwordHash,
            // Quan hệ gán vai trò qua bảng liên kết UserRole.
            roles: {
              // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
              create: {
                // Mã định danh của bản ghi.
                id: randomUUID(),
                // Vai trò được gán hoặc liên kết từ bảng Role.
                role: { connect: { id: role.id } },
              },
            },
            // Tạo/lấy hồ sơ đăng ký chủ sân trong schema mới.
            ownerApplications: {
              // Dữ liệu tạo mới; trong quan hệ đây là nested write của Prisma.
              create: {
                // Mã định danh của bản ghi.
                id: randomUUID(),
                // Tên cơ sở kinh doanh trong hồ sơ chủ sân.
                businessName: input.businessName,
                // Tên người đại diện nộp hồ sơ.
                representativeName: input.name.trim(),
                // Điện thoại kinh doanh trong OwnerApplication.
                businessPhone: input.phone,
                // Địa chỉ kinh doanh trong OwnerApplication.
                businessAddress: input.address,
              },
            },
          },
        });
      });
    } catch (error) {
      // Nhận diện lỗi Prisma để đổi mã lỗi kỹ thuật thành thông báo nghiệp vụ phù hợp.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        // Dừng thao tác và trả HTTP 409 vì dữ liệu/trạng thái hiện tại xung đột với yêu cầu.
        throw new ConflictException('Email đã được đăng ký');
      }
      // Ném lại lỗi chưa được xử lý để không che giấu lỗi hệ thống.
      throw error;
    }

    // Phiên đăng nhập và JWT trả từ AuthService sau khi tạo tài khoản.
    const session = await this.auth.login({ email, password: input.password });
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return { ...session, ownerProfile: await this.getProfile(session.user.id) };
  }

  // Đọc OwnerApplication được nộp gần nhất rồi đổi tên trường cho cấu trúc hồ sơ chủ sân của API.
  async getProfile(userId: string) {
    // Hồ sơ chủ sân được truy vấn; thứ tự submittedAt giảm dần chọn hồ sơ mới nhất.
    const application = await this.prisma.ownerApplication.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { userId },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { submittedAt: 'desc' },
      // Chỉ lấy các cột được chỉ định, tránh đọc dữ liệu không cần thiết.
      select: {
        // Tên cơ sở kinh doanh trong hồ sơ chủ sân.
        businessName: true,
        // Điện thoại kinh doanh trong OwnerApplication.
        businessPhone: true,
        // Địa chỉ kinh doanh trong OwnerApplication.
        businessAddress: true,
        // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
        status: true,
        // Lý do xét duyệt của OwnerApplication.
        reviewReason: true,
        // Thời điểm xét duyệt hồ sơ.
        reviewedAt: true,
        // Thời điểm nộp hồ sơ, dùng chọn hồ sơ mới nhất.
        submittedAt: true,
      },
    });
    // Không có hồ sơ đăng ký chủ sân thì trả lỗi thay vì đọc thuộc tính không tồn tại.
    if (!application) throw new NotFoundException('Không có hồ sơ chủ sân');
    // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
    return {
      // Tên cơ sở kinh doanh trong hồ sơ chủ sân.
      businessName: application.businessName,
      // Số điện thoại liên hệ.
      phone: application.businessPhone,
      // Địa chỉ của cụm sân hoặc hồ sơ kinh doanh.
      address: application.businessAddress,
      // Trạng thái hoạt động/xét duyệt/đơn, tùy bản ghi đang xử lý.
      status: application.status,
      // Lý do từ chối ở tên trường phản hồi API.
      rejectReason: application.reviewReason,
      // Thời điểm xét duyệt hồ sơ.
      reviewedAt: application.reviewedAt,
      // Thời điểm tạo bản ghi hoặc giá trị tương ứng được trả về API.
      createdAt: application.submittedAt,
    };
  }

  /**
   * Cập nhật thông tin doanh nghiệp. Nếu hồ sơ đang bị từ chối thì
   * lần cập nhật này được coi là nộp lại và chuyển về chờ duyệt.
   */
  // Sửa hồ sơ mới nhất; nếu bị REJECTED thì đưa về PENDING và xóa kết quả xét duyệt cũ.
  async updateProfile(userId: string, input: OwnerBusinessDto) {
    // Bản ghi hoặc phần tử hiện tại dùng so sánh với dữ liệu cần xử lý.
    const current = await this.prisma.ownerApplication.findFirst({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { userId },
      // Quy định thứ tự của kết quả truy vấn.
      orderBy: { submittedAt: 'desc' },
    });
    // Không có hồ sơ hiện tại để cập nhật thì trả lỗi trước khi ghi.
    if (!current) throw new NotFoundException('Không có hồ sơ chủ sân');

    await this.prisma.ownerApplication.update({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: current.id },
      // Các giá trị sẽ được ghi vào database trong thao tác này.
      data: {
        // Tên cơ sở kinh doanh trong hồ sơ chủ sân.
        businessName: input.businessName,
        // Điện thoại kinh doanh trong OwnerApplication.
        businessPhone: input.phone,
        // Địa chỉ kinh doanh trong OwnerApplication.
        businessAddress: input.address,
        // Hồ sơ REJECTED khi sửa được đưa về PENDING và xóa kết quả duyệt cũ.
        ...(current.status === 'REJECTED'
          ? { status: 'PENDING', reviewReason: null, reviewedAt: null }
          : {}),
      },
    });
    // Đọc lại hồ sơ mới nhất và ánh xạ tên trường cho API.
    return this.getProfile(userId);
  }
}
