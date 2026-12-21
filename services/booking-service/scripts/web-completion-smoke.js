// Isolated fixture only: advance a confirmed booking's times in Booking's own
// database to exercise completion/reviews without waiting for the playing day.
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { OwnerClient } from '../src/owner-client.js';
import { createProjector } from '../src/projector.js';
if (process.env.ALLOW_WEB_SMOKE !== '1' || !process.env.WEB_DEMO_PASSWORD) throw new Error('Isolated demo stack opt-in required');
const config = loadConfig(); const pool = createPool(config.databaseUrl);
const projector = createProjector(pool, new OwnerClient(config.owner));
const base = process.env.BASE_URL ?? 'http://gateway:8080';
let checks = 0;
async function call(path, token, method = 'GET', body, expected = 200) {
  const res = await fetch(`${base}/api/v1${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  assert.equal(res.status, expected, `${method} ${path}`); checks++; return res.json();
}
try {
  const login = async (email) => (await call('/auth/login', null, 'POST', { email, password: process.env.WEB_DEMO_PASSWORD }, 201)).accessToken;
  const customer = await login('customer@sportground.test'); const owner = await login('owner@sportground.test');
  const date = new Date(Date.now() + (900 + Math.floor(Math.random() * 200)) * 86400000).toISOString().slice(0, 10);
  const hold = await call('/bookings/holds', customer, 'POST', { fieldId: 'a0000000-0000-4000-8000-000000000007', startAt: `${date}T10:00:00+07:00`, endAt: `${date}T11:00:00+07:00` }, 201);
  await call(`/bookings/holds/${hold.id}/confirm`, customer, 'POST', { customerName: 'Completion test', customerPhone: '0912345678' });
  await call(`/owner/bookings/${hold.id}/confirm`, owner, 'PATCH');
  await call(`/owner/bookings/${hold.id}/complete`, owner, 'PATCH', undefined, 409);
  await call('/reviews', customer, 'POST', { bookingId: hold.id, rating: 5 }, 409);
  const past = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const segments = hold.priceSegments.map((segment) => ({ ...segment, date: past }));
  await pool.query('UPDATE bookings SET start_at=$2,end_at=$3,price_segments=$4::jsonb,updated_at=now() WHERE id=$1', [hold.id, `${past}T10:00:00+07:00`, `${past}T11:00:00+07:00`, JSON.stringify(segments)]);
  await projector.flush();
  const before = await call(`/owner/revenue?from=${past}&to=${past}`, owner);
  assert.ok(before.totalRevenue >= 120000);
  assert.equal((await call(`/owner/bookings/${hold.id}/complete`, owner, 'PATCH')).status, 'COMPLETED');
  await projector.flush();
  const history = await call('/bookings?status=COMPLETED', customer);
  assert.equal(history.items.find((item) => item.id === hold.id).canReview, true);
  await call('/reviews', customer, 'POST', { bookingId: hold.id, rating: 5, comment: 'Kiểm tra tích hợp qua Gateway' }, 201);
  await call('/reviews', customer, 'POST', { bookingId: hold.id, rating: 5 }, 409);
  const reviewed = (await call('/bookings?status=COMPLETED', customer)).items.find((item) => item.id === hold.id);
  assert.equal(reviewed.canReview, false); assert.equal(reviewed.review.rating, 5);
  const after = await call(`/owner/revenue?from=${past}&to=${past}`, owner);
  assert.equal(after.totalRevenue, before.totalRevenue);
  console.log(JSON.stringify({ result: 'passed', checks, scenario: 'completion timing, review eligibility, duplicate prevention, completed revenue retained', fixture: 'Booking database clock adjustment' }));
} finally { await pool.end(); }
