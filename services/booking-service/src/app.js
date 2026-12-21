import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from 'express';
import { requireAuth } from './auth.js';
import { errorBody, errorHandler } from './errors.js';

const openApi = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'));

/**
 * Tạo ứng dụng Express. Tách riêng khỏi server.js để test được mà không cần mở cổng.
 * Mọi đường dẫn nằm dưới /api/v1.
 */
export function createApp({ service, owner, pool, jwtSecret, projector, log = () => undefined }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  // Mã yêu cầu: nhận từ Gateway (X-Request-Id) hoặc tự tạo, để nối log giữa các dịch vụ
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') ?? randomUUID();
    res.set('X-Request-Id', req.id);
    const started = Date.now();
    res.on('finish', () => {
      log({ event: 'http', requestId: req.id, method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Date.now() - started });
    });
    next();
  });

  const api = express.Router();
  const auth = requireAuth(jwtSecret, { owner, role: 'CUSTOMER' });
  const ownerAuth = requireAuth(jwtSecret, { owner, role: 'OWNER' });
  const mutate = async (name, ...args) => {
    const result = await service[name](...args);
    // A backlog or slow projection must not turn a committed booking into a
    // Gateway timeout. The durable worker continues after this short window.
    if (projector) {
      let timer;
      try { await Promise.race([projector.flush(), new Promise((resolve) => { timer = setTimeout(resolve, 250); })]); }
      finally { clearTimeout(timer); }
    }
    return result;
  };
  const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

  // ---- Vận hành ----
  api.get('/health', wrap(async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', service: 'booking', database: 'connected', ownerCircuit: owner.breakerSnapshot() });
    } catch {
      res.status(503).json({ status: 'error', service: 'booking', database: 'unavailable' });
    }
  }));
  api.get('/openapi.json', (_req, res) => res.json(openApi));

  // ---- Khách hàng ----
  api.post('/bookings/holds', auth, wrap(async (req, res) => {
    res.status(201).json(await mutate('hold', req.user, req.body));
  }));
  api.post('/bookings/holds/:id/confirm', auth, wrap(async (req, res) => {
    res.json(await mutate('confirmHold', req.user, req.params.id, req.body));
  }));
  api.delete('/bookings/holds/:id', auth, wrap(async (req, res) => {
    await mutate('releaseHold', req.user, req.params.id);
    res.status(204).end();
  }));
  api.get('/bookings', auth, wrap(async (req, res) => {
    res.json(await service.listMine(req.user, req.query));
  }));
  api.get('/bookings/:id', auth, wrap(async (req, res) => {
    res.json(await service.getMine(req.user, req.params.id));
  }));
  api.patch('/bookings/:id/cancel', auth, wrap(async (req, res) => {
    res.json(await mutate('cancel', req.user, req.params.id, req.body));
  }));

  // ---- Chủ sân (giao diện chủ sân gọi các API này, không tự ghi vào dữ liệu đơn) ----
  api.get('/owner/bookings', ownerAuth, wrap(async (req, res) => {
    res.json(await service.ownerList(req.user, req.query));
  }));
  api.patch('/owner/bookings/:id/confirm', ownerAuth, wrap(async (req, res) => {
    res.json(await mutate('ownerDecide', req.user, req.params.id, 'CONFIRMED', req.body));
  }));
  api.patch('/owner/bookings/:id/reject', ownerAuth, wrap(async (req, res) => {
    res.json(await mutate('ownerDecide', req.user, req.params.id, 'REJECTED', req.body));
  }));
  api.patch('/owner/bookings/:id/complete', ownerAuth, wrap(async (req, res) => {
    res.json(await mutate('ownerDecide', req.user, req.params.id, 'COMPLETED', req.body));
  }));

  app.use('/api/v1', api);
  app.use((req, res) => {
    res.status(404).json(errorBody(404, `Không có API ${req.method} ${req.path}`, req.originalUrl));
  });
  app.use(errorHandler);
  return app;
}
