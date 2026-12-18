import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { CircuitBreaker } from '../src/circuit-breaker.js';
import { OwnerClient } from '../src/owner-client.js';

// Dịch vụ Chủ sân giả lập: hành vi điều khiển bằng biến `mode`
let mode = 'ok';
let calls = 0;
let server;
let baseUrl;

before(async () => {
  server = createServer((req, res) => {
    calls += 1;
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (mode === 'ok') return send(200, { slotMinutes: 60, totalPrice: 120000, segments: [] });
    if (mode === 'closed') return send(409, { statusCode: 409, message: 'Field is closed' });
    if (mode === 'unavailable') return send(503, { message: 'down' });
    if (mode === 'flaky') return calls === 1 ? send(503, {}) : send(200, { slotMinutes: 60, totalPrice: 1 });
    if (mode === 'slow') return setTimeout(() => send(200, {}), 500);
    return send(500, {});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => new Promise((resolve) => {
  server.closeAllConnections();
  server.close(resolve);
}));

function client(overrides = {}) {
  return new OwnerClient({
    baseUrl, serviceToken: 'x'.repeat(24), timeoutMs: 100, retries: 2, retryDelayMs: 1,
    breakerThreshold: 3, breakerResetMs: 60_000, resilienceMode: 'safe', ...overrides,
  });
}
const range = [new Date('2026-12-20T11:00:00Z'), new Date('2026-12-20T12:00:00Z')];
const fieldId = 'a0000000-0000-4000-8000-000000000007';

describe('OwnerClient', () => {
  it('trả báo giá khi Chủ sân trả 200', async () => {
    mode = 'ok'; calls = 0;
    const quote = await client().getOperationalQuote(fieldId, ...range);
    assert.equal(quote.totalPrice, 120000);
  });

  it('lỗi nghiệp vụ 409 được giữ nguyên, KHÔNG thử lại', async () => {
    mode = 'closed'; calls = 0;
    await assert.rejects(client().getOperationalQuote(fieldId, ...range), { statusCode: 409, code: 'FIELD_UNAVAILABLE' });
    assert.equal(calls, 1);
  });

  it('503 thoáng qua được thử lại rồi thành công', async () => {
    mode = 'flaky'; calls = 0;
    const quote = await client().getOperationalQuote(fieldId, ...range);
    assert.equal(quote.totalPrice, 1);
    assert.equal(calls, 2);
  });

  it('503 liên tục -> 503 sau 1 + 2 lần thử lại', async () => {
    mode = 'unavailable'; calls = 0;
    await assert.rejects(client().getOperationalQuote(fieldId, ...range), { statusCode: 503, code: 'OWNER_UNAVAILABLE' });
    assert.equal(calls, 3);
  });

  it('chậm quá timeout -> 504', async () => {
    mode = 'slow'; calls = 0;
    await assert.rejects(client({ retries: 0 }).getOperationalQuote(fieldId, ...range), { statusCode: 504, code: 'OWNER_TIMEOUT' });
  });

  it('không kết nối được -> 503', async () => {
    const offline = client({ baseUrl: 'http://127.0.0.1:1/api/v1', retries: 0 });
    await assert.rejects(offline.getOperationalQuote(fieldId, ...range), { statusCode: 503 });
  });

  it('circuit breaker mở sau 3 lần lỗi và chặn ngay không gọi sang', async () => {
    mode = 'unavailable';
    const c = client({ retries: 0 });
    for (let i = 0; i < 3; i += 1) await assert.rejects(c.getOperationalQuote(fieldId, ...range), { statusCode: 503 });
    calls = 0;
    await assert.rejects(c.getOperationalQuote(fieldId, ...range), /circuit breaker/);
    assert.equal(calls, 0);
  });
});

describe('CircuitBreaker', () => {
  it('OPEN -> HALF_OPEN sau resetMs -> CLOSED khi thành công', () => {
    let t = 0;
    const breaker = new CircuitBreaker({ threshold: 2, resetMs: 100, now: () => t });
    breaker.recordFailure(); breaker.recordFailure();
    assert.equal(breaker.state, 'OPEN');
    assert.equal(breaker.allowRequest(), false);
    t = 150;
    assert.equal(breaker.allowRequest(), true);
    assert.equal(breaker.state, 'HALF_OPEN');
    breaker.recordSuccess();
    assert.equal(breaker.state, 'CLOSED');
  });
});
