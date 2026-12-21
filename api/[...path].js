// Vercel's only API entry point. It forwards bytes to Gateway and contains no
// authentication, pricing or booking decisions. Secrets stay on the server.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const raw = process.env.GATEWAY_URL;
  if (!raw) return res.status(503).json({ message: 'Gateway is not configured' });
  let base;
  try {
    base = new URL(raw);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) throw new Error();
  } catch { return res.status(503).json({ message: 'Gateway configuration is invalid' }); }
  const path = new URL(req.url, 'http://frontend.local');
  if (!path.pathname.startsWith('/api/v1/')) return res.status(404).end();
  const target = new URL(base.origin);
  target.pathname = path.pathname;
  target.search = path.search;
  const blocked = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'accept-encoding']);
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (!blocked.has(key.toLowerCase()) && typeof value === 'string') headers[key] = value;
  }
  try {
    let body;
    if (!['GET', 'HEAD'].includes(req.method)) {
      const chunks = []; let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4 * 1024 * 1024) return res.status(413).json({ message: 'Ảnh hoặc nội dung vượt giới hạn 4 MB' });
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const upstream = await fetch(target, { method: req.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    res.statusCode = upstream.status;
    for (const [key, value] of upstream.headers) {
      if (!['content-length', 'content-encoding', 'connection', 'transfer-encoding', 'cache-control'].includes(key)) res.setHeader(key, value);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    res.status(error.name === 'TimeoutError' ? 504 : 503).json({ message: 'Không kết nối được Gateway. Vui lòng thử lại.' });
  }
};
module.exports.config = { api: { bodyParser: false } };
