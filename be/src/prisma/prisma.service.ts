import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { Pool } from 'pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  private readonly pool: Pool;

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ?? process.env.DATABASE_URL_POOLED;
    if (!connectionString) {
      throw new Error('DATABASE_URL or DATABASE_URL_POOLED is required');
    }
    // Prisma's timestamptz decoder expects PostgreSQL to return UTC timestamps.
    const pool = new Pool({ connectionString, options: '-c timezone=UTC' });
    super({ adapter: new PrismaPg(pool) });
    this.pool = pool;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool.end();
  }
}
