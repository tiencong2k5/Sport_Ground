import { randomBytes } from 'node:crypto';
import { withTransaction } from './db.js';
import { HttpError } from './errors.js';
import { OwnerUnavailableError } from './owner-client.js';
import {
  OCCUPYING_STATUSES,
  assertSlotCount,
  cancelBlockedReason,
  canTransition,
  isUuid,
  ownerDecisionBlockedReason,
  parseContactInput,
  parseHoldInput,
  parsePaging,
  parseReason,
} from './policy.js';

/** Trạng thái khách nhìn thấy trong lịch sử (bỏ các lượt giữ chỗ tạm) */
const VISIBLE_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'REJECTED', 'CANCELLED'];

const OVERLAP_SQL = `tstzrange(start_at, end_at, '[)') && tstzrange($2::timestamptz, $3::timestamptz, '[)')`;

export class BookingService {
  constructor({ pool, owner, holdMinutes = 5, resilienceMode = 'safe', log = () => undefined }) {
    this.pool = pool;
    this.owner = owner;
    this.holdMinutes = holdMinutes;
    this.safe = resilienceMode !== 'naive';
    this.log = log;
  }

  /**
   * LUỒNG NHIỀU BƯỚC qua 2 dịch vụ: giữ chỗ 5 phút.
   *  Bước 1 (Đặt sân): giữ khung giờ trong DB của mình (HOLD) - chống trùng tại đây.
   *  Bước 2 (Chủ sân): hỏi sân có mở cửa/không bảo trì không và tính giá.
   *  Bước 3 (Đặt sân): ghi giá vào chỗ giữ.
   * Nếu bước 2 lỗi -> HOÀN TÁC bước 1 (thứ tự ngược) để không còn chỗ giữ "mồ côi".
   */
  async hold(user, body) {
    const input = parseHoldInput(body);

    // Bước 1
    const hold = await withTransaction(this.pool, async (client) => {
      // QT: mỗi khách chỉ giữ 1 chỗ tại một thời điểm -> trả chỗ giữ cũ
      const released = await client.query(
        `UPDATE bookings SET status = 'RELEASED', status_reason = 'Khách chọn khung giờ khác', updated_at = now()
         WHERE user_id = $1 AND status = 'HOLD' RETURNING id`,
        [user.id],
      );
      for (const row of released.rows) {
        await addHistory(client, row.id, 'HOLD', 'RELEASED', user.id, 'Khách chọn khung giờ khác');
      }
      // Chỗ giữ đã hết hạn nhưng chưa được dọn vẫn nằm trong exclusion constraint -> dọn trước
      await client.query(
        `UPDATE bookings SET status = 'EXPIRED', updated_at = now()
         WHERE field_id = $1 AND status = 'HOLD' AND hold_expires_at <= now() AND ${OVERLAP_SQL}`,
        [input.fieldId, input.startAt, input.endAt],
      );
      // QT3: không trùng giờ với đơn đang chiếm chỗ (lớp 1; lớp 2 là exclusion constraint)
      const overlap = await client.query(
        `SELECT 1 FROM bookings WHERE field_id = $1 AND status = ANY($4) AND ${OVERLAP_SQL} LIMIT 1`,
        [input.fieldId, input.startAt, input.endAt, OCCUPYING_STATUSES],
      );
      if (overlap.rowCount > 0) {
        throw new HttpError(409, 'Khung giờ đã có người giữ hoặc đặt', 'SLOT_TAKEN');
      }
      const created = await client.query(
        `INSERT INTO bookings (code, user_id, field_id, start_at, end_at, status, hold_expires_at)
         VALUES ($1, $2, $3, $4, $5, 'HOLD', now() + make_interval(mins => $6))
         RETURNING *`,
        [newCode(), user.id, input.fieldId, input.startAt, input.endAt, this.holdMinutes],
      );
      await addHistory(client, created.rows[0].id, null, 'HOLD', user.id, 'Giữ chỗ');
      return created.rows[0];
    });

    // Bước 2
    let quote;
    try {
      quote = await this.owner.getOperationalQuote(input.fieldId, input.startAt, input.endAt);
      assertSlotCount(input.startAt, input.endAt, quote.slotMinutes);
      // Bước 3: a failed snapshot write must not leave an unpriced hold behind.
      const updated = await this.pool.query(
        `UPDATE bookings SET total_price = $2, slot_minutes = $3, field_snapshot = $4::jsonb,
          price_segments = $5::jsonb, quote_version = $6, updated_at = now()
         WHERE id = $1 AND status = 'HOLD' AND hold_expires_at > now() RETURNING *`,
        [hold.id, quote.totalPrice, quote.slotMinutes, JSON.stringify(quote.field ?? null),
          JSON.stringify(quote.segments ?? []), quote.quoteVersion ?? null],
      );
      if (!updated.rows[0]) throw new HttpError(409, 'Lượt giữ chỗ đã thay đổi; vui lòng chọn lại', 'HOLD_NOT_ACTIVE');
      return toView(updated.rows[0]);
    } catch (error) {
      if (this.safe) {
        await this.compensateHold(hold.id, user.id, error);
      } else {
        this.log({ level: 'warn', event: 'hold_left_without_compensation', holdId: hold.id });
      }
      throw error;
    }

  }

  /** Hoàn tác bước 1: trả lại khung giờ đã giữ */
  async compensateHold(holdId, userId, cause) {
    const reason = cause instanceof OwnerUnavailableError
      ? 'Hoàn tác: dịch vụ Chủ sân không khả dụng'
      : `Hoàn tác: ${cause?.message ?? 'Chủ sân từ chối'}`;
    try {
      const result = await this.pool.query(
        `UPDATE bookings SET status = 'RELEASED', status_reason = $2, updated_at = now()
         WHERE id = $1 AND status = 'HOLD' RETURNING id`,
        [holdId, reason],
      );
      if (result.rowCount) await addHistory(this.pool, holdId, 'HOLD', 'RELEASED', userId, reason);
      this.log({ level: 'info', event: 'hold_compensated', holdId, reason });
    } catch (error) {
      // Nếu hoàn tác cũng lỗi: chỗ giữ vẫn tự hết hạn sau 5 phút (lưới an toàn cuối)
      this.log({ level: 'error', event: 'hold_compensation_failed', holdId, error: error.message });
    }
  }

  /** Khách gửi form trong thời gian giữ chỗ: HOLD -> PENDING (chờ chủ sân duyệt) */
  async confirmHold(user, holdId, body) {
    assertUuid(holdId);
    const contact = parseContactInput(body);
    const hold = await this.findOwned(user.id, holdId, 'Không tìm thấy lượt giữ chỗ');
    if (hold.status !== 'HOLD') {
      throw new HttpError(409, `Lượt giữ chỗ không còn hiệu lực (trạng thái: ${hold.status})`, 'HOLD_NOT_ACTIVE');
    }
    if (new Date(hold.hold_expires_at) <= new Date()) {
      await this.expireOne(hold.id);
      throw new HttpError(410, 'Lượt giữ chỗ đã hết hạn 5 phút; vui lòng chọn lại khung giờ', 'HOLD_EXPIRED');
    }

    // Hỏi lại Chủ sân: trong 5 phút giữ chỗ, chủ sân có thể đã khóa bảo trì hoặc đổi giá.
    // Nếu Chủ sân không khả dụng: KHÔNG đổi gì, giữ nguyên HOLD và trả 503 để khách thử lại khi còn hạn.
    let quote;
    try {
      quote = await this.owner.getOperationalQuote(hold.field_id, new Date(hold.start_at), new Date(hold.end_at));
    } catch (error) {
      if (!(error instanceof OwnerUnavailableError) && error.statusCode < 500) {
        await this.compensateHold(hold.id, user.id, error);
      }
      throw error;
    }

    if (Number(hold.total_price) !== Number(quote.totalPrice) ||
        (hold.quote_version && hold.quote_version !== quote.quoteVersion)) {
      throw new HttpError(409, 'Bảng giá đã thay đổi. Hãy bỏ giữ chỗ và chọn lại để xem giá mới trước khi xác nhận.', 'PRICE_CHANGED');
    }

    return withTransaction(this.pool, async (client) => {
      const result = await client.query(
        `UPDATE bookings
          SET status = 'PENDING', hold_expires_at = NULL, total_price = $3, slot_minutes = $4,
              customer_name = $5, customer_phone = $6, note = $7, customer_email = $8, updated_at = now()
         WHERE id = $1 AND user_id = $2 AND status = 'HOLD' AND hold_expires_at > now()
         RETURNING *`,
        [hold.id, user.id, hold.total_price, hold.slot_minutes, contact.customerName, contact.customerPhone, contact.note, user.email ?? null],
      );
      if (result.rowCount !== 1) {
        throw new HttpError(410, 'Lượt giữ chỗ vừa hết hạn; vui lòng chọn lại khung giờ', 'HOLD_EXPIRED');
      }
      await addHistory(client, hold.id, 'HOLD', 'PENDING', user.id, 'Khách gửi form đặt sân');
      return toView(result.rows[0]);
    });
  }

  /** Khách bỏ giữ chỗ. Gọi lại nhiều lần vẫn an toàn (idempotent). */
  async releaseHold(user, holdId) {
    assertUuid(holdId);
    const result = await this.pool.query(
      `UPDATE bookings SET status = 'RELEASED', status_reason = 'Khách bỏ giữ chỗ', updated_at = now()
       WHERE id = $1 AND user_id = $2 AND status = 'HOLD' RETURNING id`,
      [holdId, user.id],
    );
    if (result.rowCount) await addHistory(this.pool, holdId, 'HOLD', 'RELEASED', user.id, 'Khách bỏ giữ chỗ');
  }

  /** Lịch sử đặt sân của khách: lọc sắp tới/đã qua, trạng thái, phân trang */
  async listMine(user, query) {
    const { page, limit } = parsePaging(query);
    const statuses = parseStatusFilter(query.status);
    const scope = query.scope ?? 'all';
    if (!['all', 'upcoming', 'past'].includes(scope)) {
      throw new HttpError(400, 'scope phải là all, upcoming hoặc past', 'VALIDATION');
    }
    const timeFilter = scope === 'upcoming' ? 'AND end_at > now()' : scope === 'past' ? 'AND end_at <= now()' : '';
    const order = scope === 'upcoming' ? 'ASC' : 'DESC';
    const where = `user_id = $1 AND status = ANY($2) ${timeFilter}`;
    const [items, total] = await Promise.all([
      this.pool.query(
        `SELECT * FROM bookings WHERE ${where} ORDER BY start_at ${order} LIMIT $3 OFFSET $4`,
        [user.id, statuses, limit, (page - 1) * limit],
      ),
      this.pool.query(`SELECT count(*)::int AS total FROM bookings WHERE ${where}`, [user.id, statuses]),
    ]);
    const reviews = typeof this.owner.getReviews === 'function' ? await this.owner.getReviews(items.rows.map((row) => row.id)) : [];
    return { items: items.rows.map((row) => {
      const review = reviews.find((item) => item.bookingId === row.id) ?? null;
      return { ...toView(row), review, canReview: row.status === 'COMPLETED' && !review };
    }), total: total.rows[0].total, page, limit };
  }

  /** Chi tiết một đơn của khách, kèm lịch sử trạng thái */
  async getMine(user, bookingId) {
    assertUuid(bookingId);
    const booking = await this.findOwned(user.id, bookingId, 'Không tìm thấy đơn đặt sân');
    const history = await this.pool.query(
      `SELECT old_status, new_status, reason, created_at FROM booking_status_history
       WHERE booking_id = $1 ORDER BY created_at, id`,
      [bookingId],
    );
    return {
      ...toView(booking),
      history: history.rows.map((row) => ({
        from: row.old_status,
        to: row.new_status,
        reason: row.reason,
        at: row.created_at.toISOString(),
      })),
    };
  }

  /** QT4: khách hủy đơn theo quy định */
  async cancel(user, bookingId, body) {
    assertUuid(bookingId);
    const reason = parseReason(body);
    const booking = await this.findOwned(user.id, bookingId, 'Không tìm thấy đơn đặt sân');
    if (!canTransition(booking.status, 'CANCELLED')) {
      throw new HttpError(409, `Không thể hủy đơn ở trạng thái ${booking.status}`, 'INVALID_STATUS');
    }
    const blocked = cancelBlockedReason(booking);
    if (blocked) throw new HttpError(422, blocked, 'CANCEL_NOT_ALLOWED');
    return this.transition(booking, 'CANCELLED', user.id, reason ?? 'Khách hủy đơn');
  }

  /** Danh sách đơn của các sân thuộc chủ sân (hỏi Chủ sân để biết sân nào là của họ) */
  async ownerList(user, query) {
    const { page, limit } = parsePaging({ ...query, limit: query.pageSize ?? query.limit });
    const statuses = parseStatusFilter(query.status);
    let fieldIds = await this.owner.listOwnedFieldIds(user.token, query.venueId);
    if (query.fieldId) fieldIds = fieldIds.filter((id) => id === query.fieldId);
    if (fieldIds.length === 0) return { items: [], total: 0, page, limit, pageSize: limit };
    const params = [fieldIds, statuses];
    let where = 'field_id = ANY($1::uuid[]) AND status = ANY($2)';
    const from = parseVnDate(query.from);
    const to = parseVnDate(query.to);
    if (from && to && from > to) throw new HttpError(400, 'from phải trước hoặc bằng to', 'VALIDATION');
    if (from) { params.push(from); where += ` AND end_at > $${params.length}`; }
    if (to) { params.push(new Date(to.getTime() + 86400000)); where += ` AND start_at < $${params.length}`; }
    const [items, total] = await Promise.all([
      this.pool.query(
        `SELECT * FROM bookings WHERE ${where} ORDER BY start_at ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, (page - 1) * limit],
      ),
      this.pool.query(`SELECT count(*)::int AS total FROM bookings WHERE ${where}`, params),
    ]);
    return { items: items.rows.map((row) => toView(row)), total: total.rows[0].total, page, limit, pageSize: limit };
  }

  /** QT5: chủ sân duyệt (CONFIRMED) hoặc từ chối (REJECTED) đơn đang chờ */
  async ownerDecide(user, bookingId, target, body) {
    assertUuid(bookingId);
    const reason = target === 'REJECTED' ? parseReason(body) : null;
    const found = await this.pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
    const booking = found.rows[0];
    if (!booking || !VISIBLE_STATUSES.includes(booking.status)) {
      throw new HttpError(404, 'Không tìm thấy đơn đặt sân', 'BOOKING_NOT_FOUND');
    }
    // Quyền sở hữu sân thuộc dữ liệu của Chủ sân -> hỏi Chủ sân. Chủ sân lỗi -> 503, không đổi trạng thái.
    try {
      await this.owner.assertOwnsField(booking.field_id, user.token);
    } catch (error) {
      if (error.code === 'FIELD_NOT_FOUND') {
        throw new HttpError(404, 'Không tìm thấy đơn đặt sân', 'BOOKING_NOT_FOUND');
      }
      throw error;
    }
    const blocked = ownerDecisionBlockedReason(booking, target);
    if (blocked) throw new HttpError(409, blocked, 'INVALID_STATUS');
    const defaultReason = target === 'COMPLETED' ? 'Chủ sân hoàn tất lượt chơi' : target === 'CONFIRMED' ? 'Chủ sân xác nhận' : 'Chủ sân từ chối';
    return this.transition(booking, target, user.id, reason ?? defaultReason);
  }

  /** Dọn chỗ giữ hết hạn (chạy định kỳ mỗi phút) */
  async expireHolds() {
    const result = await this.pool.query(
      `WITH expired AS (
         UPDATE bookings SET status = 'EXPIRED', updated_at = now()
         WHERE status = 'HOLD' AND hold_expires_at <= now() RETURNING id
       )
       INSERT INTO booking_status_history (booking_id, old_status, new_status, reason)
       SELECT id, 'HOLD', 'EXPIRED', 'Hết 5 phút giữ chỗ' FROM expired
       RETURNING booking_id`,
    );
    return result.rowCount;
  }

  async expireOne(bookingId) {
    const result = await this.pool.query(
      `UPDATE bookings SET status = 'EXPIRED', updated_at = now()
       WHERE id = $1 AND status = 'HOLD' AND hold_expires_at <= now() RETURNING id`,
      [bookingId],
    );
    if (result.rowCount) await addHistory(this.pool, bookingId, 'HOLD', 'EXPIRED', null, 'Hết 5 phút giữ chỗ');
  }

  async findOwned(userId, bookingId, notFoundMessage) {
    const result = await this.pool.query('SELECT * FROM bookings WHERE id = $1 AND user_id = $2', [bookingId, userId]);
    if (!result.rows[0]) throw new HttpError(404, notFoundMessage, 'BOOKING_NOT_FOUND');
    return result.rows[0];
  }

  /** Đổi trạng thái có điều kiện "trạng thái vẫn như lúc đọc" (chống ghi đè khi 2 người thao tác cùng lúc) */
  async transition(booking, target, actorId, reason) {
    return withTransaction(this.pool, async (client) => {
      const result = await client.query(
        `UPDATE bookings SET status = $3, status_reason = $4, updated_at = now()
         WHERE id = $1 AND status = $2 RETURNING *`,
        [booking.id, booking.status, target, reason],
      );
      if (result.rowCount !== 1) {
        throw new HttpError(409, 'Đơn vừa được xử lý ở nơi khác; vui lòng tải lại', 'STALE_STATUS');
      }
      await addHistory(client, booking.id, booking.status, target, actorId, reason);
      return toView(result.rows[0]);
    });
  }
}

async function addHistory(client, bookingId, from, to, actorId, reason) {
  await client.query(
    `INSERT INTO booking_status_history (booking_id, old_status, new_status, changed_by, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [bookingId, from, to, actorId, reason],
  );
}

function assertUuid(value) {
  if (!isUuid(value)) throw new HttpError(400, 'Mã đơn phải là UUID', 'VALIDATION');
}

function parseStatusFilter(status) {
  if (status === undefined || status === '') return VISIBLE_STATUSES;
  if (!VISIBLE_STATUSES.includes(status)) {
    throw new HttpError(400, `status phải là một trong ${VISIBLE_STATUSES.join(', ')}`, 'VALIDATION');
  }
  return [status];
}

function parseVnDate(value) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, 'Ngày phải có dạng YYYY-MM-DD', 'VALIDATION');
  const date = new Date(`${value}T00:00:00+07:00`);
  if (!Number.isFinite(date.getTime()) || new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'Ngày không hợp lệ', 'VALIDATION');
  }
  return date;
}

function newCode() {
  return `BK-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function toView(row, now = new Date()) {
  const blocked = ['PENDING', 'CONFIRMED'].includes(row.status) ? cancelBlockedReason(row, now) : null;
  return {
    id: row.id,
    code: row.code,
    bookingCode: row.code,
    userId: row.user_id,
    fieldId: row.field_id,
    startAt: new Date(row.start_at).toISOString(),
    endAt: new Date(row.end_at).toISOString(),
    status: row.status,
    holdExpiresAt: row.hold_expires_at ? new Date(row.hold_expires_at).toISOString() : null,
    slotMinutes: row.slot_minutes ?? null,
    totalPrice: row.total_price === null || row.total_price === undefined ? null : Number(row.total_price),
    customerName: row.customer_name ?? null,
    customerPhone: row.customer_phone ?? null,
    customerEmail: row.customer_email ?? null,
    user: { id: row.user_id, name: row.customer_name ?? '', email: row.customer_email ?? '', phone: row.customer_phone ?? null },
    field: row.field_snapshot ?? null,
    priceSegments: row.price_segments ?? [],
    quoteVersion: row.quote_version ?? null,
    rejectReason: row.status_reason ?? null,
    cancellationReason: row.status_reason ?? null,
    cancelReason: row.status === 'CANCELLED' ? row.status_reason ?? null : null,
    cancelledAt: row.status === 'CANCELLED' ? new Date(row.updated_at).toISOString() : null,
    note: row.note ?? null,
    statusReason: row.status_reason ?? null,
    canCancel: ['PENDING', 'CONFIRMED'].includes(row.status) && blocked === null,
    cancelBlockedReason: blocked,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}
