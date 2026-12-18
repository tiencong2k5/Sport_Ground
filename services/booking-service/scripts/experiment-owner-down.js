// THÍ NGHIỆM LỖI: dịch vụ Chủ sân ngừng chạy trong khi khách vẫn giữ chỗ qua Gateway.
// Đo: mã trạng thái, thời gian phản hồi, số chỗ giữ "mồ côi" còn lại trong DB Đặt sân,
// và số khung giờ bị khóa oan sau khi Chủ sân chạy lại.
//
// Cách chạy với Docker (trong container booking-service, đã có BOOKING_DATABASE_URL và JWT_SECRET):
//   docker compose stop owner-service
//   docker compose exec -e BASE_URL=http://gateway:8080 booking-service node scripts/experiment-owner-down.js
//   docker compose start owner-service
//   (đợi owner-service healthy) rồi chạy lại với PHASE=verify để kiểm tra khung giờ có bị khóa oan không
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const baseUrl = process.env.BASE_URL ?? 'http://localhost:8080';
const secret = process.env.JWT_SECRET;
const fieldId = process.env.FIELD_ID ?? 'a0000000-0000-4000-8000-000000000007';
const total = Number(process.env.REQUESTS ?? 20);
const phase = process.env.PHASE ?? 'run';
const databaseUrl = process.env.BOOKING_DATABASE_URL;
if (!secret || !databaseUrl) {
  console.error('Cần JWT_SECRET và BOOKING_DATABASE_URL');
  process.exit(1);
}

const token = (sub) => jwt.sign({ sub, tokenUse: 'access', tokenVersion: 0 }, secret, { algorithm: 'HS256', expiresIn: '1h' });
// Khung giờ cố định cho thí nghiệm: 10:00-11:00 các ngày từ +100 đến +100+N (tránh đụng dữ liệu khác)
function slot(index) {
  const day = new Date(Date.now() + 7 * 3600_000 + (100 + index) * 86_400_000).toISOString().slice(0, 10);
  return { fieldId, startAt: `${day}T10:00:00+07:00`, endAt: `${day}T11:00:00+07:00` };
}

async function hold(index) {
  const started = performance.now();
  try {
    const res = await fetch(`${baseUrl}/api/v1/bookings/holds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token(randomUUID())}` },
      body: JSON.stringify(slot(index)),
      signal: AbortSignal.timeout(30_000),
    });
    const body = await res.json().catch(() => ({}));
    // Chỉ ghi mã lỗi nghiệp vụ (với 201, trường code là mã đơn nên bỏ qua)
    return { status: res.status, code: res.status >= 400 ? body.code ?? null : null, ms: performance.now() - started };
  } catch (error) {
    return { status: error.name === 'TimeoutError' ? 'client-timeout-30s' : 'network-error', code: null, ms: performance.now() - started };
  }
}

function summarize(results) {
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const byStatus = {};
  for (const r of results) {
    const key = `${r.status}${r.code ? ` ${r.code}` : ''}`;
    byStatus[key] = (byStatus[key] ?? 0) + 1;
  }
  return {
    requests: results.length,
    byStatus,
    avgMs: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
    p95Ms: Math.round(times[Math.min(times.length - 1, Math.floor(times.length * 0.95))]),
    maxMs: Math.round(times[times.length - 1]),
  };
}

const pool = new pg.Pool({ connectionString: databaseUrl });
const ranges = Array.from({ length: total }, (_, i) => slot(i));
const countActiveHolds = async () => {
  const result = await pool.query(
    `SELECT count(*)::int AS n FROM bookings
     WHERE field_id = $1 AND status = 'HOLD' AND hold_expires_at > now() AND start_at = ANY($2::timestamptz[])`,
    [fieldId, ranges.map((r) => r.startAt)],
  );
  return result.rows[0].n;
};

if (phase === 'run') {
  const before = await countActiveHolds();
  const results = [];
  for (let i = 0; i < total; i += 1) results.push(await hold(i));
  const orphanHolds = (await countActiveHolds()) - before;
  console.log(JSON.stringify({ phase, baseUrl, ...summarize(results), orphanHoldsLeft: orphanHolds }, null, 2));
} else {
  // Sau khi Chủ sân chạy lại: cùng các khung giờ đó, khách mới có giữ được không?
  const results = [];
  for (let i = 0; i < total; i += 1) results.push(await hold(i));
  const ok = results.filter((r) => r.status === 201).length;
  console.log(JSON.stringify({ phase, ...summarize(results), slotsBookable: ok, slotsWronglyBlocked: total - ok }, null, 2));
  // Dọn: trả lại các chỗ giữ vừa tạo
  await pool.query(
    `UPDATE bookings SET status = 'RELEASED', status_reason = 'Dọn sau thí nghiệm', updated_at = now()
     WHERE field_id = $1 AND status = 'HOLD' AND start_at = ANY($2::timestamptz[])`,
    [fieldId, ranges.map((r) => r.startAt)],
  );
}
await pool.end();
