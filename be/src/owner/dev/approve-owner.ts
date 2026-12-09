// MỤC 2 - Công cụ phát triển: duyệt hồ sơ mới nhất của email truyền qua dòng lệnh; không phải API admin công khai.
/**
 * Duyệt nhanh một tài khoản chủ sân khi phát triển, trong lúc chờ màn hình duyệt của mục 3.
 * Chạy: npm run owner:approve -- <email>
 */
// Nạp { createDevPrisma } từ ./dev-prisma để dùng trong file này.
import { createDevPrisma } from './dev-prisma';

// Điểm chạy của script duyệt chủ sân: đọc email, tìm hồ sơ mới nhất, cập nhật và đóng kết nối.
async function main() {
  // Chuẩn hóa/lấy email để đăng ký, đăng nhập hoặc tìm tài khoản trong script.
  const email = process.argv[2]?.trim().toLowerCase();
  // Thiếu email dòng lệnh thì báo cách dùng và kết thúc script với mã lỗi.
  if (!email) {
    // Ghi thông báo lỗi cho người chạy script; không phải dữ liệu phản hồi HTTP.
    console.error('Cách dùng: npm run owner:approve -- <email>');
    // Kết thúc script với mã lỗi để terminal biết thao tác thất bại.
    process.exit(1);
  }
  const { prisma, close } = createDevPrisma();
  // Tách khối có thể phát sinh lỗi để chuyển lỗi nghiệp vụ phù hợp và bảo đảm dọn tài nguyên nếu có finally.
  try {
    // Người dùng đã xác thực hoặc tài khoản được tìm trong database.
    const user = await prisma.user.findUnique({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { email },
      // Lấy thêm dữ liệu các bảng có quan hệ; không phải tạo thêm bản ghi.
      include: { ownerApplications: { orderBy: { submittedAt: 'desc' }, take: 1 } },
    });
    // Hồ sơ chủ sân được truy vấn; thứ tự submittedAt giảm dần chọn hồ sơ mới nhất.
    const application = user?.ownerApplications[0];
    // Không có tài khoản hoặc hồ sơ mới nhất thì báo lỗi, không cập nhật nhầm hồ sơ.
    if (!user || !application) {
      // Ghi thông báo lỗi cho người chạy script; không phải dữ liệu phản hồi HTTP.
      console.error(`Không tìm thấy hồ sơ chủ sân cho ${email}`);
      // Đặt mã thoát lỗi nhưng vẫn để finally đóng kết nối trước khi kết thúc.
      process.exitCode = 1;
      return;
    }
    await prisma.ownerApplication.update({
      // Điều kiện chọn bản ghi trước khi đọc, cập nhật, đếm hoặc xóa.
      where: { id: application.id },
      // Các giá trị sẽ được ghi vào database trong thao tác này.
      data: { status: 'APPROVED', reviewReason: null, reviewedAt: new Date() },
    });
    // Thông báo kết quả của script trên terminal.
    console.log(`Đã duyệt chủ sân ${email}`);
  } finally {
    // Luôn đóng Prisma client và pool trong finally, kể cả khi script gặp lỗi.
    await close();
  }
}

main().catch((error: unknown) => {
  // Ghi thông báo lỗi cho người chạy script; không phải dữ liệu phản hồi HTTP.
  console.error(error);
  // Kết thúc script với mã lỗi để terminal biết thao tác thất bại.
  process.exit(1);
});
