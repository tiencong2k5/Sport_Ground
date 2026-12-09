// MỤC 2 - Tạo kết nối Prisma riêng cho script ngoài NestJS; trả hàm close để giải phóng client và pool.
// Nạp { PrismaPg } từ @prisma/adapter-pg để dùng trong file này.
import { PrismaPg } from '@prisma/adapter-pg';
// Nạp { Pool } từ pg để dùng trong file này.
import { Pool } from 'pg';
// Nạp các kiểu/enum sinh từ schema Prisma.
import { PrismaClient } from '../../generated/prisma/client';

/** Prisma client cho các script dev chạy ngoài Nest (đọc DATABASE_URL từ be/.env). */
// Đọc cấu hình, tạo pool UTC và PrismaClient ngoài Nest; trả thêm hàm close để dọn kết nối.
export function createDevPrisma() {
  // Tách khối có thể phát sinh lỗi để chuyển lỗi nghiệp vụ phù hợp và bảo đảm dọn tài nguyên nếu có finally.
  try {
    process.loadEnvFile('.env');
  } catch {
    // Không có .env: dùng biến môi trường sẵn có.
  }
  // Chuỗi kết nối lấy từ DATABASE_URL; không ghi giá trị bí mật này ra log.
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  // Pool PostgreSQL dùng UTC để đọc/ghi thời gian nhất quán.
  const pool = new Pool({ connectionString, options: '-c timezone=UTC' });
  // PrismaClient riêng của script phát triển, dùng adapter PostgreSQL.
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  // Trả object kết quả; đây là cấu trúc dữ liệu phản hồi, không phải thao tác ghi thêm database.
  return {
    prisma,
    close: async () => {
      // Đóng Prisma client để script không giữ kết nối sau khi hoàn thành.
      await prisma.$disconnect();
      // Giải phóng toàn bộ kết nối trong pool PostgreSQL.
      await pool.end();
    },
  };
}
