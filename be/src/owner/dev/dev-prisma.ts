import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../../generated/prisma/client';

/** Prisma client cho các script dev chạy ngoài Nest (đọc DATABASE_URL từ be/.env). */
export function createDevPrisma() {
  try {
    process.loadEnvFile('.env');
  } catch {
    // Không có .env: dùng biến môi trường sẵn có.
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString, options: '-c timezone=UTC' });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  return {
    prisma,
    close: async () => {
      await prisma.$disconnect();
      await pool.end();
    },
  };
}
