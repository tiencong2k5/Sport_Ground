import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { HttpError } from './errors.js';

export function createPool(databaseUrl) {
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 3000,
    query_timeout: 5000,
  });
}

/** Tạo bảng khi khởi động (idempotent). Khóa advisory để 2 bản chạy cùng lúc không đụng nhau. */
export async function migrate(pool) {
  const sql = (await Promise.all(['001_init.sql', '002_web_integration.sql'].map(
    (name) => readFile(new URL(`./sql/${name}`, import.meta.url), 'utf8'),
  ))).join('\n');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(424242)');
    await client.query(sql);
  } finally {
    await client.query('SELECT pg_advisory_unlock(424242)').catch(() => undefined);
    client.release();
  }
}

/** Chờ DB sẵn sàng khi container vừa khởi động. */
export async function waitForDatabase(pool, attempts = 20, delayMs = 1000) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

const SERIALIZATION_FAILURE = '40001';
const EXCLUSION_VIOLATION = '23P01';

/**
 * Chạy `work` trong transaction SERIALIZABLE.
 * Hai mã lỗi của PostgreSQL nghĩa là "có người vừa đặt cùng lúc" -> trả 409 cho khách.
 */
export async function withTransaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (error?.code === SERIALIZATION_FAILURE || error?.code === EXCLUSION_VIOLATION) {
      throw new HttpError(409, 'Khung giờ vừa được người khác giữ hoặc đặt; vui lòng chọn giờ khác', 'SLOT_TAKEN');
    }
    throw error;
  } finally {
    client.release();
  }
}
