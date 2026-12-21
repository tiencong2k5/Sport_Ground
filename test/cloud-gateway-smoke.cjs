// Creates one disposable CUSTOMER for a live Gateway smoke check. No demo
// admin or catalog is seeded. Credentials remain in process memory only.
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
if (process.env.ALLOW_CLOUD_SMOKE !== '1' || !process.env.BASE_URL) throw new Error('Set ALLOW_CLOUD_SMOKE=1 and BASE_URL for the intended deployment');
const base = process.env.BASE_URL.replace(/\/$/, '');
let checks = 0;
async function call(path, { method = 'GET', token, body, expected = 200 } = {}) {
  const response = await fetch(`${base}${path}`, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, expected, `${method} ${path}`); checks++;
  return response.json();
}
(async () => {
  await call('/health'); await call('/services/owner/health'); await call('/services/booking/health');
  await call('/api/v1/fields');
  await call('/api/v1/internal/web/session', { expected: 404 });
  await call('/api/v1/bookings', { expected: 401 });
  const input = { email: `cloud-smoke-${randomUUID()}@sportground.test`, password: `CloudCheck!${randomBytes(18).toString('hex')}`, name: 'Kiểm tra Gateway cloud', phone: '0912345678' };
  await call('/api/v1/auth/register', { method: 'POST', body: input, expected: 201 });
  const { accessToken } = await call('/api/v1/auth/login', { method: 'POST', body: { email: input.email, password: input.password }, expected: 201 });
  const me = await call('/api/v1/auth/me', { token: accessToken }); assert.equal(me.email, input.email);
  const history = await call('/api/v1/bookings', { token: accessToken }); assert.equal(history.total, 0);
  await call('/api/v1/owner/bookings', { token: accessToken, expected: 403 });
  await call('/api/v1/admin/dashboard', { token: accessToken, expected: 403 });
  const date = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
  await call('/api/v1/bookings/holds', { method: 'POST', token: accessToken, expected: 404,
    body: { fieldId: randomUUID(), startAt: `${date}T10:00:00+07:00`, endAt: `${date}T11:00:00+07:00` } });
  assert.equal((await call('/api/v1/bookings', { token: accessToken })).total, 0);
  console.log(JSON.stringify({ result: 'passed', checks, base, scenario: 'live health, registration/login, session, Booking roles, internal isolation, invalid-field compensation', note: 'Created one CUSTOMER smoke fixture; no catalog/admin seed' }));
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
