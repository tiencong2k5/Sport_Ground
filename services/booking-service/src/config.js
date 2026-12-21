// Mọi cấu hình lấy từ biến môi trường (địa chỉ service khác, DB, bí mật).

function required(name, minLength = 1) {
  const value = process.env[name];
  if (!value || value.length < minLength) {
    throw new Error(`${name} is required${minLength > 1 ? ` (min ${minLength} characters)` : ''}`);
  }
  return value;
}

function integer(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a non-negative integer`);
  return value;
}

export function loadConfig() {
  return {
    port: integer('PORT', integer('BOOKING_PORT', 3013)),
    bind: process.env.BOOKING_BIND ?? '0.0.0.0',
    databaseUrl: required('BOOKING_DATABASE_URL'),
    jwtSecret: required('JWT_SECRET', 24),
    owner: {
      // Địa chỉ dịch vụ Chủ sân, ví dụ http://owner-service:3012/api/v1
      baseUrl: required('OWNER_SERVICE_URL').replace(/\/+$/, ''),
      serviceToken: required('OWNER_SERVICE_TOKEN', 24),
      // Thời gian chờ tối đa cho MỘT lần gọi
      timeoutMs: integer('OWNER_TIMEOUT_MS', 1500),
      // Số lần thử lại (chỉ cho lời gọi GET, chỉ khi lỗi hạ tầng)
      retries: integer('OWNER_RETRIES', 2),
      retryDelayMs: integer('OWNER_RETRY_DELAY_MS', 200),
      // Circuit breaker: mở mạch sau N lỗi hạ tầng liên tiếp, thử lại sau X ms
      breakerThreshold: integer('OWNER_BREAKER_THRESHOLD', 5),
      breakerResetMs: integer('OWNER_BREAKER_RESET_MS', 10000),
    },
    // "safe" (mặc định): có timeout/retry/hoàn tác. "naive": tắt để đo số liệu TRƯỚC khi xử lý lỗi.
    resilienceMode: process.env.BOOKING_RESILIENCE_MODE === 'naive' ? 'naive' : 'safe',
    holdMinutes: integer('BOOKING_HOLD_MINUTES', 5),
  };
}
