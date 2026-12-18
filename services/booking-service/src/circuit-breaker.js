/**
 * Circuit breaker đơn giản cho lời gọi sang dịch vụ Chủ sân.
 * - CLOSED: gọi bình thường. Đếm lỗi hạ tầng liên tiếp.
 * - OPEN: sau `threshold` lỗi liên tiếp, chặn ngay (trả 503 tức thì) trong `resetMs`.
 * - HALF_OPEN: hết `resetMs` thì cho 1 lời gọi thử; thành công -> CLOSED, lỗi -> OPEN lại.
 * Lỗi nghiệp vụ (4xx) KHÔNG làm mở mạch, vì dịch vụ bên kia vẫn khỏe.
 */
export class CircuitBreaker {
  constructor({ threshold, resetMs, now = () => Date.now() }) {
    this.threshold = threshold;
    this.resetMs = resetMs;
    this.now = now;
    this.state = 'CLOSED';
    this.failures = 0;
    this.openedAt = 0;
  }

  /** true nếu được phép gọi */
  allowRequest() {
    if (this.threshold === 0) return true;
    if (this.state === 'OPEN' && this.now() - this.openedAt >= this.resetMs) {
      this.state = 'HALF_OPEN';
      return true;
    }
    return this.state !== 'OPEN';
  }

  recordSuccess() {
    this.state = 'CLOSED';
    this.failures = 0;
  }

  recordFailure() {
    this.failures += 1;
    if (this.state === 'HALF_OPEN' || (this.threshold > 0 && this.failures >= this.threshold)) {
      this.state = 'OPEN';
      this.openedAt = this.now();
    }
  }

  snapshot() {
    return { state: this.state, consecutiveFailures: this.failures };
  }
}
