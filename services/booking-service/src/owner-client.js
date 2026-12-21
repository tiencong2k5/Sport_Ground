import { CircuitBreaker } from './circuit-breaker.js';
import { HttpError } from './errors.js';

/** Lỗi hạ tầng: dịch vụ Chủ sân chậm, tắt hoặc trả 5xx. Khác với lỗi nghiệp vụ 4xx. */
export class OwnerUnavailableError extends HttpError {
  constructor(statusCode, message, cause) {
    super(statusCode, message, statusCode === 504 ? 'OWNER_TIMEOUT' : 'OWNER_UNAVAILABLE');
    this.cause = cause;
  }
}

const RETRYABLE_STATUS = new Set([502, 503, 504]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Client gọi dịch vụ Chủ sân.
 * - Mỗi lần gọi có timeout (AbortSignal.timeout).
 * - Chỉ thử lại lời gọi GET (đọc, an toàn khi lặp) và chỉ khi lỗi hạ tầng; không thử lại lỗi 4xx.
 * - Circuit breaker chặn nhanh khi Chủ sân lỗi liên tục.
 */
export class OwnerClient {
  constructor(options, { fetchImpl = fetch, log = () => undefined } = {}) {
    this.options = options;
    this.fetch = fetchImpl;
    this.log = log;
    this.safe = options.resilienceMode !== 'naive';
    this.breaker = new CircuitBreaker({
      threshold: this.safe ? options.breakerThreshold : 0,
      resetMs: options.breakerResetMs,
    });
  }

  /** Hỏi Chủ sân: sân có phục vụ khung giờ này không, giá bao nhiêu. Không phải xác nhận còn chỗ. */
  async getOperationalQuote(fieldId, startAt, endAt) {
    const query = new URLSearchParams({ startAt: startAt.toISOString(), endAt: endAt.toISOString() });
    try {
      return await this.request(`/internal/owner/fields/${encodeURIComponent(fieldId)}/operational-quote?${query}`, {
        headers: { 'X-Owner-Service-Token': this.options.serviceToken },
      });
    } catch (error) {
      // Token dịch vụ bị từ chối = cấu hình sai giữa hai dịch vụ, không phải lỗi của khách
      if (error.code === 'OWNER_UNAUTHORIZED') {
        throw new OwnerUnavailableError(502, 'Dịch vụ Chủ sân từ chối token dịch vụ (kiểm tra OWNER_SERVICE_TOKEN)');
      }
      throw error;
    }
  }

  /** Kiểm tra người gọi (JWT chủ sân) có sở hữu sân này không. Chủ sân trả 404 nếu không sở hữu. */
  async assertOwnsField(fieldId, bearerToken) {
    await this.request(`/owner/fields/${encodeURIComponent(fieldId)}`, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
  }

  /** Danh sách mã sân thuộc chủ sân đang đăng nhập */
  async listOwnedFieldIds(bearerToken, venueId) {
    const venues = await this.request('/owner/venues', {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    return (Array.isArray(venues) ? venues : []).filter((venue) => !venueId || venue.id === venueId).flatMap((venue) =>
      (venue.fields ?? []).map((field) => field.id),
    );
  }

  breakerSnapshot() {
    return this.breaker.snapshot();
  }

  async getSession(bearerToken) {
    return this.request('/internal/web/session', { headers: {
      Authorization: `Bearer ${bearerToken}`, 'X-Owner-Service-Token': this.options.serviceToken,
    } });
  }

  async getReviews(ids) {
    if (!ids.length) return [];
    return this.request(`/internal/web/reviews?ids=${encodeURIComponent(ids.join(','))}`, {
      headers: { 'X-Owner-Service-Token': this.options.serviceToken },
    });
  }

  // This POST is an idempotent projection, never a create-hold retry.
  async publishProjection(eventId, booking) {
    const response = await this.fetch(`${this.options.baseUrl}/internal/web/projections`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Owner-Service-Token': this.options.serviceToken },
      body: JSON.stringify({ eventId, booking }), signal: AbortSignal.timeout(this.options.timeoutMs),
    });
    if (!response.ok) throw new Error(`Owner projection returned ${response.status}`);
  }

  async request(path, { headers = {} } = {}) {
    if (!this.breaker.allowRequest()) {
      throw new OwnerUnavailableError(503, 'Dịch vụ Chủ sân đang lỗi liên tục (circuit breaker mở); vui lòng thử lại sau');
    }
    const maxAttempts = this.safe ? 1 + this.options.retries : 1;
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const started = Date.now();
      try {
        const response = await this.fetch(`${this.options.baseUrl}${path}`, {
          method: 'GET',
          headers: { Accept: 'application/json', ...headers },
          ...(this.safe ? { signal: AbortSignal.timeout(this.options.timeoutMs) } : {}),
        });
        this.log({ event: 'owner_call', path: path.split('?')[0], attempt, status: response.status, ms: Date.now() - started });

        if (response.ok) {
          this.breaker.recordSuccess();
          return await response.json();
        }
        if (RETRYABLE_STATUS.has(response.status)) {
          lastError = new OwnerUnavailableError(503, `Dịch vụ Chủ sân trả ${response.status}`);
        } else if (response.status >= 500) {
          // 500: lỗi bên Chủ sân nhưng thử lại cũng không chắc khỏi -> không retry
          this.breaker.recordFailure();
          throw new OwnerUnavailableError(502, 'Dịch vụ Chủ sân gặp lỗi nội bộ');
        } else {
          // 4xx: lỗi nghiệp vụ/quyền. Dịch vụ bên kia vẫn khỏe nên không tính vào breaker.
          this.breaker.recordSuccess();
          throw await toBusinessError(response);
        }
      } catch (error) {
        if (error instanceof HttpError && !(error instanceof OwnerUnavailableError)) throw error;
        // Chế độ "naive" (đo số liệu TRƯỚC khi xử lý): không phân loại lỗi, để lỗi gốc bay ra thành 500
        if (!this.safe) throw error;
        if (error instanceof OwnerUnavailableError && error.statusCode === 502) throw error;
        const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
        lastError = error instanceof OwnerUnavailableError
          ? error
          : new OwnerUnavailableError(
              timedOut ? 504 : 503,
              timedOut
                ? `Dịch vụ Chủ sân không phản hồi trong ${this.options.timeoutMs} ms`
                : 'Không kết nối được dịch vụ Chủ sân',
              error,
            );
        this.log({ event: 'owner_call_failed', path: path.split('?')[0], attempt, error: lastError.message, ms: Date.now() - started });
      }
      if (attempt < maxAttempts) await sleep(this.options.retryDelayMs * attempt);
    }
    this.breaker.recordFailure();
    throw lastError;
  }
}

/** Chuyển lỗi 4xx của Chủ sân thành lỗi nghiệp vụ của Đặt sân */
async function toBusinessError(response) {
  const body = await response.json().catch(() => null);
  const detail = Array.isArray(body?.message) ? body.message.join('; ') : body?.message;
  switch (response.status) {
    case 400:
      return new HttpError(400, `Chủ sân từ chối dữ liệu: ${detail ?? 'không hợp lệ'}`, 'OWNER_REJECTED_INPUT');
    case 401:
      // Với lời gọi nội bộ: token dịch vụ sai là lỗi cấu hình, không phải lỗi của khách
      return new HttpError(401, 'Thông tin xác thực không được dịch vụ Chủ sân chấp nhận', 'OWNER_UNAUTHORIZED');
    case 403:
      return new HttpError(403, detail ?? 'Không có quyền chủ sân', 'NOT_OWNER');
    case 404:
      return new HttpError(404, 'Không tìm thấy sân đang hoạt động', 'FIELD_NOT_FOUND');
    case 409:
      return new HttpError(409, `Sân không phục vụ khung giờ này: ${detail ?? 'ngoài giờ hoặc đang bảo trì'}`, 'FIELD_UNAVAILABLE');
    default:
      return new HttpError(response.status, detail ?? 'Dịch vụ Chủ sân từ chối yêu cầu');
  }
}
