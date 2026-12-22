// Only run against a separately provisioned demo/test stack. All requests use
// Gateway; this script does not connect to Owner's database or print credentials.
import assert from 'node:assert/strict';
const base = process.env.BASE_URL ?? 'http://gateway:8080';
const healthBase = process.env.SERVICE_HEALTH_BASE_URL ?? base;
const password = process.env.WEB_DEMO_PASSWORD;
if (process.env.ALLOW_WEB_SMOKE !== '1' || !password) throw new Error('Set ALLOW_WEB_SMOKE=1 and WEB_DEMO_PASSWORD for an isolated demo stack');
let checks = 0;
async function request(path, { token, method = 'GET', body, expected = 200 } = {}) {
  const target = path.startsWith('/services/') ? healthBase : base;
  const response = await fetch(`${target}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  const data = response.status === 204 ? null : await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  checks++;
  return data;
}
const login = async (email) => (await request('/api/v1/auth/login', { method: 'POST', body: { email, password }, expected: 201 })).accessToken;
const fieldId = 'a0000000-0000-4000-8000-000000000007';
await request('/services/owner/health'); await request('/services/booking/health');
const customer = await login('customer@sportground.test');
const other = await login('customer2@sportground.test');
const owner = await login('owner@sportground.test');
const admin = await login('admin@sportground.test');
const fields = await request('/api/v1/fields');
assert.ok(fields.some((field) => field.id === fieldId));
await request('/api/v1/auth/me', { token: customer });
await request('/api/v1/admin/dashboard', { token: customer, expected: 403 });
await request('/api/v1/bookings', { token: owner, expected: 403 });
await request('/api/v1/internal/web/session', { expected: 404 });
const date = new Date(Date.now() + (100 + Math.floor(Math.random() * 300)) * 86400000).toISOString().slice(0, 10);
const range = { fieldId, startAt: `${date}T10:00:00+07:00`, endAt: `${date}T11:00:00+07:00` };
const hold = await request('/api/v1/bookings/holds', { token: customer, method: 'POST', body: range, expected: 201 });
assert.equal(hold.totalPrice, 120000); assert.equal(hold.field.id, fieldId); assert.ok(hold.quoteVersion);
await request('/api/v1/bookings/holds', { token: other, method: 'POST', body: range, expected: 409 });
const schedule = await request(`/api/v1/fields/${fieldId}/availability?from=${date}&days=1`);
assert.equal(schedule.grid[0].slots.find((slot) => slot.startTime === '10:00').status, 'held');
const booking = await request(`/api/v1/bookings/holds/${hold.id}/confirm`, { token: customer, method: 'POST', body: { customerName: 'Khách demo', customerPhone: '0912345678', customerEmail: 'customer@sportground.test' } });
assert.equal(booking.status, 'PENDING');
const ownerList = await request(`/api/v1/owner/bookings?pageSize=5&fieldId=${fieldId}&from=${date}&to=${date}`, { token: owner });
assert.ok(ownerList.items.some((item) => item.id === booking.id)); assert.equal(ownerList.pageSize, 5);
await request(`/api/v1/owner/bookings/${booking.id}/confirm`, { token: owner, method: 'PATCH' });
const history = await request('/api/v1/bookings', { token: customer });
assert.equal(history.items.find((item) => item.id === booking.id).status, 'CONFIRMED');
await request('/api/v1/owner/overview', { token: owner });
await request('/api/v1/owner/revenue', { token: owner });
const dashboard = await request('/api/v1/admin/dashboard', { token: admin });
assert.ok(dashboard.totals.totalBookings >= 1);
const complaint = await request('/api/v1/complaints', { token: customer, method: 'POST', expected: 201,
  body: { bookingId: booking.id, category: 'OTHER', title: 'Kiểm tra tích hợp', description: 'Kiểm tra dữ liệu đơn từ Booking Service qua Gateway.' } });
assert.equal(complaint.bookingId, booking.id);
await request('/api/v1/notifications', { token: customer });
await request(`/api/v1/bookings/${booking.id}/cancel`, { token: customer, method: 'PATCH', body: { reason: 'Kết thúc kiểm tra' } });
const free = await request(`/api/v1/fields/${fieldId}/availability?from=${date}&days=1`);
assert.equal(free.grid[0].slots.find((slot) => slot.startTime === '10:00').status, 'available');
console.log(JSON.stringify({ result: 'passed', checks, scenario: 'real login, roles, holds, conflict, price snapshot, projection, owner confirmation, dashboard, complaint, notifications, cancellation' }));
