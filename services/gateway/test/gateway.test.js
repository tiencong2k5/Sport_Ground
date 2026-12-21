import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import { createGateway } from '../src/app.js';

const secret = 's'.repeat(32);
const token = jwt.sign({ sub: 'c0000000-0000-4000-8000-000000000001', tokenUse: 'access' }, secret);
const servers = [];

function listen(server) {
  servers.push(server);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
}

// Dịch vụ giả: trả lại tên dịch vụ và đường dẫn nhận được
const echo = (name) => createServer((req, res) => {
  if (req.url.startsWith('/api/v1/bookings/slow')) {
    setTimeout(() => res.end('late'), 400);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ service: name, url: req.url, requestId: req.headers['x-request-id'] }));
});

let gateway;
before(async () => {
  const bookingUrl = await listen(echo('booking'));
  const ownerUrl = await listen(echo('owner'));
  const app = createGateway({
    bookingUrl, ownerUrl: process.env.TEST_OWNER_DOWN ? 'http://127.0.0.1:1' : ownerUrl,
    jwtSecret: secret, upstreamTimeoutMs: 200, rateLimitMax: 1000, rateLimitWindowMs: 60_000, allowedOrigins: [],
  });
  gateway = await listen(createServer(app));
});
after(() => Promise.all(servers.map((s) => new Promise((resolve) => { s.closeAllConnections(); s.close(resolve); }))));

const call = (path, headers = {}) => fetch(`${gateway}${path}`, { headers });
const auth = { Authorization: `Bearer ${token}` };

describe('Gateway', () => {
  it('routes login, registration, catalog and supporting UI modules to Owner', async () => {
    for (const path of ['/api/v1/auth/login', '/api/v1/owner/register', '/api/v1/fields/search', '/api/v1/admin/dashboard', '/api/v1/reviews', '/api/v1/complaints', '/api/v1/notifications']) {
      assert.equal((await (await call(path)).json()).service, 'owner');
    }
  });
  it('định tuyến /api/v1/bookings sang Đặt sân, giữ nguyên đường dẫn, gắn X-Request-Id', async () => {
    const res = await call('/api/v1/bookings?page=1', auth);
    const body = await res.json();
    assert.equal(body.service, 'booking');
    assert.equal(body.url, '/api/v1/bookings?page=1');
    assert.ok(body.requestId);
  });

  it('/api/v1/owner/bookings sang Đặt sân, /api/v1/owner/venues sang Chủ sân', async () => {
    assert.equal((await (await call('/api/v1/owner/bookings', auth)).json()).service, 'booking');
    assert.equal((await (await call('/api/v1/owner/venues', auth)).json()).service, 'owner');
  });

  it('chặn thiếu/sai token ngay tại Gateway (401)', async () => {
    assert.equal((await call('/api/v1/bookings')).status, 401);
    assert.equal((await call('/api/v1/bookings', { Authorization: 'Bearer abc' })).status, 401);
  });

  it('không mở đường dẫn nội bộ /api/v1/internal ra ngoài', async () => {
    assert.equal((await call('/api/v1/internal/owner/fields/x/operational-quote')).status, 404);
  });

  it('/services/booking/health -> /api/v1/health của Đặt sân', async () => {
    const body = await (await call('/services/booking/health')).json();
    assert.equal(body.url, '/api/v1/health');
  });

  it('dịch vụ chậm quá timeout -> 504', async () => {
    assert.equal((await call('/api/v1/bookings/slow', auth)).status, 504);
  });

  it('dịch vụ tắt (không kết nối được) -> 503', async () => {
    const app = createGateway({
      bookingUrl: 'http://127.0.0.1:1', ownerUrl: 'http://127.0.0.1:1', jwtSecret: secret,
      upstreamTimeoutMs: 2000, rateLimitMax: 1000, rateLimitWindowMs: 60_000, allowedOrigins: [],
    });
    const down = await listen(createServer(app));
    const res = await fetch(`${down}/api/v1/bookings`, { headers: auth });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).source, 'gateway');
  });
});
