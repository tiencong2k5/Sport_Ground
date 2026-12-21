// Quy tắc nghiệp vụ của dịch vụ Đặt sân, viết thành hàm thuần để test không cần DB.
import { HttpError } from './errors.js';

/** QT1: mỗi đơn tối đa 4 khung giờ liên tiếp */
export const MAX_SLOTS_PER_BOOKING = 4;
/** QT4: đơn đã xác nhận phải hủy trước giờ chơi ít nhất 2 giờ */
export const CONFIRMED_CANCEL_NOTICE_MS = 2 * 60 * 60 * 1000;

/** Trạng thái đang chiếm khung giờ (dùng chung với exclusion constraint trong SQL) */
export const OCCUPYING_STATUSES = ['HOLD', 'PENDING', 'CONFIRMED'];

/** Vòng đời đơn: trạng thái nào được chuyển sang trạng thái nào */
const TRANSITIONS = {
  HOLD: ['PENDING', 'EXPIRED', 'RELEASED'],
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED', 'COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
  RELEASED: [],
};

export function canTransition(from, to) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Bắt buộc có múi giờ (Z hoặc +07:00) để không hiểu nhầm giờ địa phương
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;
const VN_PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

export function isUuid(value) {
  return typeof value === 'string' && UUID.test(value);
}

/** Kiểm tra dữ liệu giữ chỗ. Giờ mở cửa/khung giờ do dịch vụ Chủ sân kiểm tra. */
export function parseHoldInput(body, now = new Date()) {
  const errors = [];
  if (!isUuid(body?.fieldId)) errors.push('fieldId phải là UUID');
  for (const key of ['startAt', 'endAt']) {
    if (typeof body?.[key] !== 'string' || !ISO_WITH_OFFSET.test(body[key]) || Number.isNaN(Date.parse(body[key]))) {
      errors.push(`${key} phải là thời gian ISO 8601 có múi giờ, ví dụ 2026-12-20T18:00:00+07:00`);
    }
  }
  if (errors.length) throw new HttpError(400, errors.join('; '), 'VALIDATION');

  const startAt = new Date(body.startAt);
  const endAt = new Date(body.endAt);
  if (endAt <= startAt) throw new HttpError(400, 'endAt phải sau startAt', 'VALIDATION');
  // QT6: không đặt giờ đã qua
  if (startAt <= now) throw new HttpError(422, 'Không thể đặt khung giờ đã qua', 'PAST_SLOT');
  return { fieldId: body.fieldId.toLowerCase(), startAt, endAt };
}

/** QT1: số khung giờ phải nguyên và không vượt quá 4 */
export function assertSlotCount(startAt, endAt, slotMinutes) {
  const minutes = (endAt.getTime() - startAt.getTime()) / 60_000;
  const slots = minutes / slotMinutes;
  if (!Number.isInteger(slots) || slots < 1) {
    throw new HttpError(422, `Thời lượng phải là bội số của ${slotMinutes} phút`, 'MISALIGNED_SLOT');
  }
  if (slots > MAX_SLOTS_PER_BOOKING) {
    throw new HttpError(422, `Mỗi lần đặt tối đa ${MAX_SLOTS_PER_BOOKING} khung giờ liên tiếp`, 'TOO_MANY_SLOTS');
  }
  return slots;
}

/** Thông tin liên hệ khi gửi form đặt sân */
export function parseContactInput(body) {
  const name = typeof body?.customerName === 'string' ? body.customerName.trim() : '';
  const phone = typeof body?.customerPhone === 'string' ? body.customerPhone.replace(/[\s.-]/g, '') : '';
  const note = typeof body?.note === 'string' ? body.note.trim() : undefined;
  const errors = [];
  if (name.length < 2 || name.length > 100) errors.push('customerName dài 2-100 ký tự');
  if (!VN_PHONE.test(phone)) errors.push('customerPhone phải là số điện thoại Việt Nam hợp lệ');
  if (note !== undefined && note.length > 500) errors.push('note tối đa 500 ký tự');
  if (errors.length) throw new HttpError(400, errors.join('; '), 'VALIDATION');
  return { customerName: name, customerPhone: phone, note: note || null };
}

export function parseReason(body, max = 300) {
  if (body?.reason === undefined || body?.reason === null) return null;
  if (typeof body.reason !== 'string' || body.reason.trim().length > max) {
    throw new HttpError(400, `reason là chuỗi tối đa ${max} ký tự`, 'VALIDATION');
  }
  return body.reason.trim() || null;
}

/**
 * QT4 - quy định hủy của khách:
 * - PENDING: hủy được trước giờ bắt đầu.
 * - CONFIRMED: hủy trước giờ bắt đầu ít nhất 2 giờ.
 * Trả về null nếu được hủy, ngược lại trả về lý do.
 */
export function cancelBlockedReason(booking, now = new Date()) {
  if (!canTransition(booking.status, 'CANCELLED')) return `Không thể hủy đơn ở trạng thái ${booking.status}`;
  const startAt = new Date(booking.start_at ?? booking.startAt);
  if (startAt <= now) return 'Giờ chơi đã bắt đầu';
  if (booking.status === 'CONFIRMED' && startAt.getTime() - now.getTime() < CONFIRMED_CANCEL_NOTICE_MS) {
    return 'Đơn đã xác nhận chỉ hủy được trước giờ chơi ít nhất 2 giờ';
  }
  return null;
}

/** QT5: chủ sân chỉ duyệt/từ chối đơn đang chờ và chưa tới giờ chơi */
export function ownerDecisionBlockedReason(booking, target, now = new Date()) {
  if (!canTransition(booking.status, target)) {
    return `Chỉ xử lý được đơn đang chờ duyệt (hiện tại: ${booking.status})`;
  }
  if (target === 'CONFIRMED' && new Date(booking.start_at ?? booking.startAt) <= now) {
    return 'Không thể duyệt đơn đã quá giờ bắt đầu';
  }
  if (target === 'COMPLETED' && new Date(booking.end_at ?? booking.endAt) > now) {
    return 'Chỉ hoàn thành đơn sau khi đã hết giờ chơi';
  }
  return null;
}

export function parsePaging(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 10 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1) throw new HttpError(400, 'page phải là số nguyên ≥ 1', 'VALIDATION');
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new HttpError(400, 'limit phải từ 1 đến 50', 'VALIDATION');
  }
  return { page, limit };
}
