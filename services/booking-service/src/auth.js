import jwt from 'jsonwebtoken';
import { HttpError } from './errors.js';
import { isUuid } from './policy.js';

/**
 * Xác thực JWT (cùng định dạng với hệ thống hiện có: { sub, tokenUse: 'access' }).
 * Đặt sân không lưu người dùng: chỉ cần biết mã người gọi (sub).
 * Quyền chủ sân được kiểm tra bằng cách hỏi dịch vụ Chủ sân (xem owner-client.js).
 */
export function requireAuth(secret) {
  return (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      next(new HttpError(401, 'Thiếu access token (Authorization: Bearer ...)', 'UNAUTHENTICATED'));
      return;
    }
    try {
      const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (payload.tokenUse !== 'access' || !isUuid(payload.sub)) throw new Error('invalid payload');
      req.user = { id: payload.sub.toLowerCase(), token };
      next();
    } catch {
      next(new HttpError(401, 'Access token không hợp lệ hoặc đã hết hạn', 'UNAUTHENTICATED'));
    }
  };
}
