import { createGateway } from './app.js';

function required(name, minLength = 1) {
  const value = process.env[name];
  if (!value || value.length < minLength) throw new Error(`${name} is required`);
  return value;
}
const number = (name, fallback) => (process.env[name] ? Number(process.env[name]) : fallback);

// Địa chỉ các dịch vụ lấy từ biến môi trường
const config = {
  port: number('PORT', number('GATEWAY_PORT', 8080)),
  bind: process.env.GATEWAY_BIND ?? '0.0.0.0',
  bookingUrl: required('BOOKING_SERVICE_URL'),
  ownerUrl: required('OWNER_SERVICE_URL'),
  jwtSecret: required('JWT_SECRET', 24),
  upstreamTimeoutMs: number('GATEWAY_UPSTREAM_TIMEOUT_MS', 8000),
  rateLimitMax: number('GATEWAY_RATE_LIMIT_MAX', 120),
  rateLimitWindowMs: number('GATEWAY_RATE_LIMIT_WINDOW_MS', 60_000),
  allowedOrigins: (process.env.GATEWAY_ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
};

const log = (entry) => console.log(JSON.stringify({ time: new Date().toISOString(), service: 'gateway', ...entry }));
const app = createGateway(config, { log });
const server = app.listen(config.port, config.bind, () => {
  log({ event: 'started', port: config.port, bookingUrl: config.bookingUrl, ownerUrl: config.ownerUrl });
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
