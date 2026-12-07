import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../../generated/prisma/client';

/**
 * Seed dữ liệu sân mẫu để thử tìm kiếm / lọc sân (mục 1.1, 1.2).
 * Chạy: npm run db:seed:fields (đọc DATABASE_URL từ be/.env). Chạy lại nhiều lần không bị trùng.
 */
const SAMPLE_FIELDS = [
  { name: 'Sân bóng Mỹ Đình - Sân 1', sportType: 'Bóng đá', location: 'Nam Từ Liêm, Hà Nội', pricePerHour: 400000 },
  { name: 'Sân bóng Mỹ Đình - Sân 2', sportType: 'Bóng đá', location: 'Nam Từ Liêm, Hà Nội', pricePerHour: 400000 },
  { name: 'Sân bóng Mỹ Đình - Sân 3', sportType: 'Bóng đá', location: 'Nam Từ Liêm, Hà Nội', pricePerHour: 450000 },
  { name: 'Sân Cầu Giấy Arena - Sân A', sportType: 'Bóng đá', location: 'Cầu Giấy, Hà Nội', pricePerHour: 350000 },
  { name: 'Sân Cầu Giấy Arena - Sân B', sportType: 'Bóng đá', location: 'Cầu Giấy, Hà Nội', pricePerHour: 350000 },
  { name: 'Cầu lông Thanh Xuân - Sân 1', sportType: 'Cầu lông', location: 'Thanh Xuân, Hà Nội', pricePerHour: 120000 },
  { name: 'Cầu lông Thanh Xuân - Sân 2', sportType: 'Cầu lông', location: 'Thanh Xuân, Hà Nội', pricePerHour: 120000 },
  { name: 'Cầu lông Thanh Xuân - Sân 3', sportType: 'Cầu lông', location: 'Thanh Xuân, Hà Nội', pricePerHour: 120000 },
  { name: 'Tennis Hồ Tây - Sân 1', sportType: 'Tennis', location: 'Tây Hồ, Hà Nội', pricePerHour: 250000 },
  { name: 'Pickleball Quận 7 - Sân 1', sportType: 'Pickleball', location: 'Quận 7, TP. Hồ Chí Minh', pricePerHour: 180000 },
  { name: 'Pickleball Quận 7 - Sân 2', sportType: 'Pickleball', location: 'Quận 7, TP. Hồ Chí Minh', pricePerHour: 180000 },
  { name: 'Bóng rổ Thủ Đức - Sân 1', sportType: 'Bóng rổ', location: 'Thủ Đức, TP. Hồ Chí Minh', pricePerHour: 200000 },
];

// Ảnh minh họa ổn định theo tên sân (picsum.photos)
function sampleImages(name: string) {
  const seed = encodeURIComponent(name.toLowerCase().replace(/\s+/g, '-'));
  return [1, 2, 3].map(
    (index) => `https://picsum.photos/seed/${seed}-${index}/800/500`,
  );
}

async function main() {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Không có .env: dùng biến môi trường sẵn có.
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');

  const pool = new Pool({ connectionString });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    let created = 0;
    for (const field of SAMPLE_FIELDS) {
      const existing = await prisma.sportField.findFirst({
        where: { name: field.name, location: field.location },
        select: { id: true },
      });
      const data = { ...field, imageUrls: sampleImages(field.name) };
      if (existing) {
        await prisma.sportField.update({
          where: { id: existing.id },
          data: { imageUrls: data.imageUrls },
        });
        continue;
      }
      await prisma.sportField.create({ data });
      created += 1;
    }
    console.log(`Seeded ${created} sport field(s).`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void main();
