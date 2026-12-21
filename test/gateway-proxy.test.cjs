const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const handler = require('../api/[...path].js');
const received = [];
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
let upstream, proxy, base;
const ready = (async () => {
  upstream = http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    received.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
    res.writeHead(409, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'public,max-age=3600', 'X-Request-Id': 'proxy-test' });
    res.end(Buffer.from([0, 128, 255]));
  });
  process.env.GATEWAY_URL = await listen(upstream);
  proxy = http.createServer((req, res) => {
    res.status = (value) => { res.statusCode = value; return res; };
    res.json = (body) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
    handler(req, res);
  });
  base = await listen(proxy);
})();
after(async () => {
  for (const server of [proxy, upstream]) if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});
test('forwards multipart bytes, bearer, query and upstream status without caching', async () => {
  await ready;
  const body = Buffer.concat([Buffer.from('--boundary\r\nContent-Disposition: form-data; name="file"; filename="test.bin"\r\n\r\n'), Buffer.from([0, 128, 255]), Buffer.from('\r\n--boundary--\r\n')]);
  const response = await fetch(`${base}/api/v1/owner/upload?kind=field`, { method: 'POST', body,
    headers: { Authorization: 'Bearer synthetic-test', 'Content-Type': 'multipart/form-data; boundary=boundary' } });
  assert.equal(response.status, 409);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-request-id'), 'proxy-test');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from([0, 128, 255]));
  assert.equal(received[0].url, '/api/v1/owner/upload?kind=field');
  assert.equal(received[0].headers.authorization, 'Bearer synthetic-test');
  assert.equal(received[0].headers['content-type'], 'multipart/form-data; boundary=boundary');
  assert.deepEqual(received[0].body, body);
});
test('rejects paths outside the API and configuration that could redirect credentials', async () => {
  await ready;
  assert.equal((await fetch(`${base}/outside`)).status, 404);
  const original = process.env.GATEWAY_URL;
  process.env.GATEWAY_URL = 'https://name:password@example.invalid';
  const response = await fetch(`${base}/api/v1/auth/me`);
  assert.equal(response.status, 503); assert.equal(response.headers.get('cache-control'), 'no-store');
  process.env.GATEWAY_URL = original;
  assert.equal(received.length, 1);
});
test('rejects oversized bodies before contacting Gateway', async () => {
  await ready;
  assert.equal((await fetch(`${base}/api/v1/owner/upload`, { method: 'POST', body: Buffer.alloc(4 * 1024 * 1024 + 1) })).status, 413);
  assert.equal(received.length, 1);
});
