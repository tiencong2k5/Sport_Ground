import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRealtime, rawSql } from '@neon/realtime';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRealtimeDemoDto } from './realtime-demo.dto';

export interface RealtimeDemoRow {
  id: string;
  message: string;
  created_at: Date;
}

@Injectable()
export class RealtimeDemoService {
  private readonly realtime: ReturnType<typeof createRealtime> | null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = this.config.get<string>('NEON_REALTIME_SECRET');
    const databaseUrl = this.config.get<string>('DATABASE_URL');
    this.realtime = secret && databaseUrl
      ? createRealtime({ secret, db: decodeURIComponent(new URL(databaseUrl).pathname.slice(1)) })
      : null;
  }

  async sealQuery() {
    if (!this.realtime) throw new ServiceUnavailableException('Neon Realtime chưa được cấu hình');
    const query = rawSql<RealtimeDemoRow>(
      'SELECT id, message, created_at FROM realtime_demo ORDER BY created_at DESC, id DESC LIMIT 30',
    );
    return this.realtime.seal({ query });
  }

  async create(input: CreateRealtimeDemoDto) {
    const rows = await this.prisma.$queryRaw<Array<RealtimeDemoRow & { txid: string }>>`
      INSERT INTO realtime_demo (id, message)
      VALUES (${randomUUID()}::uuid, ${input.message.trim()})
      RETURNING id, message, created_at, pg_current_xact_id()::text AS txid
    `;
    return { row: rows[0], kind: 'committed' as const, txid: rows[0].txid };
  }
}
