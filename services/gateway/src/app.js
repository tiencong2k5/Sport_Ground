import { randomUUID } from 'node:crypto';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import jwt from 'jsonwebtoken';

/**
 * API Gateway - điểm vào duy nhất của hệ thống.
 * CHỈ làm 2 việc: định tuyến và áp chính sách chung (mã yêu cầu, CORS, giới hạn tần suất,
 * xác thực chữ ký JWT, timeout). KHÔNG chứa luật nghiệp vụ (không biết gì về sân, giờ, đơn).
 */
export function createGateway(config, { log = () => undefined } = {}) {
  const app = express();
  app.disable('x-powered-by');

  // Bảng định tuyến: tiền tố đường dẫn -> dịch vụ. Thứ tự quan trọng: cụ thể trước, chung sau.
  const routes = [
    { prefix: '/api/v1/owner/register', service: 'owner', auth: false },
    { prefix: '/api/v1/owner/bookings', service: 'booking', auth: true },
    { prefix: '/api/v1/bookings', service: 'booking', auth: true },
    { prefix: '/api/v1/owner', service: 'owner', auth: true },
    // Supporting UI modules (auth, catalog, admin, reviews, complaints) live in
    // Owner's web application. Their controllers enforce their own roles.
    { prefix: '/api/v1', service: 'owner', auth: false },
  ];
  const targets = { booking: config.bookingUrl, owner: config.ownerUrl };
  const matchRoute = (path) => routes.find((route) => path === route.prefix || path.startsWith(`${route.prefix}/`));

  // Chính sách 1: mã yêu cầu để nối log giữa Gateway và các dịch vụ
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') ?? randomUUID();
    req.headers['x-request-id'] = req.id;
    res.set('X-Request-Id', req.id);
    req.startedAt = Date.now();
    res.on('finish', () => {
      log({ event: 'http', requestId: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - req.startedAt, upstream: req.upstream ?? null });
    });
    next();
  });

  // Chính sách 2: CORS cho giao diện web
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && config.allowedOrigins.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Chính sách 3: giới hạn tần suất theo IP (cửa sổ cố định)
  const windows = new Map();
  app.use((req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? 'unknown';
    const current = windows.get(key);
    const entry = current && now - current.start < config.rateLimitWindowMs ? current : { start: now, count: 0 };
    entry.count += 1;
    windows.set(key, entry);
    if (entry.count > config.rateLimitMax) {
      res.set('Retry-After', String(Math.ceil((entry.start + config.rateLimitWindowMs - now) / 1000)));
      sendError(res, req, 429, 'Quá nhiều yêu cầu, vui lòng thử lại sau');
      return;
    }
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'gateway', routes: routes.map(({ prefix, service }) => ({ prefix, service })) });
  });

  // Đường dẫn nội bộ giữa các dịch vụ không được mở ra ngoài
  app.use('/api/v1/internal', (req, res) => sendError(res, req, 404, 'Không tìm thấy'));

  // Chính sách 4: kiểm tra chữ ký + hạn của JWT ngay tại cửa (dịch vụ vẫn tự kiểm tra lại)
  app.use((req, res, next) => {
    const route = matchRoute(req.path);
    if (!route?.auth) {
      next();
      return;
    }
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    try {
      if (scheme !== 'Bearer' || !token) throw new Error('missing');
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      if (payload.tokenUse !== 'access') throw new Error('wrong token use');
      req.userId = payload.sub;
      next();
    } catch {
      sendError(res, req, 401, 'Thiếu hoặc sai access token');
    }
  });

  // Định tuyến: /services/<tên>/health|openapi.json -> /api/v1/health|openapi.json của dịch vụ đó
  for (const [service, target] of Object.entries(targets)) {
    app.use(`/services/${service}`, (req, res, next) => {
      if (!['/health', '/openapi.json'].includes(req.path)) {
        sendError(res, req, 404, 'Không tìm thấy');
        return;
      }
      next();
    }, proxyTo(service, target, config, log, (path) => `/api/v1${path}`));
  }

  for (const [service, target] of Object.entries(targets)) {
    app.use(proxyTo(service, target, config, log, undefined, (path) => matchRoute(path)?.service === service));
  }

  app.use((req, res) => sendError(res, req, 404, `Gateway không có tuyến cho ${req.method} ${req.path}`));
  return app;
}

function proxyTo(service, target, config, log, pathRewrite, pathFilter) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    xfwd: true,
    // Chính sách 5: timeout khi chờ dịch vụ phía sau
    proxyTimeout: config.upstreamTimeoutMs,
    ...(pathFilter ? { pathFilter: (path) => pathFilter(path.split('?')[0]) } : {}),
    ...(pathRewrite ? { pathRewrite } : {}),
    on: {
      proxyReq: (_proxyReq, req) => {
        req.upstream = service;
      },
      error: (error, req, res) => {
        // Lỗi hạ tầng: phân biệt "chậm quá" (504) với "không kết nối được" (503)
        const elapsed = Date.now() - (req.startedAt ?? Date.now());
        const timedOut = elapsed >= config.upstreamTimeoutMs - 50;
        log({ level: 'warn', event: 'upstream_error', requestId: req.id, service, code: error.code, ms: elapsed });
        if (!res.headersSent && typeof res.writeHead === 'function') {
          sendError(res, req, timedOut ? 504 : 503, timedOut
            ? `Dịch vụ ${service} không phản hồi trong ${config.upstreamTimeoutMs} ms`
            : `Dịch vụ ${service} tạm thời không khả dụng`);
        } else {
          res.destroy?.();
        }
      },
    },
  });
}

function sendError(res, req, statusCode, message) {
  const body = JSON.stringify({ statusCode, message, path: req.originalUrl ?? req.url, requestId: req.id, timestamp: new Date().toISOString(), source: 'gateway' });
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'X-Request-Id': req.id ?? '' });
  res.end(body);
}
