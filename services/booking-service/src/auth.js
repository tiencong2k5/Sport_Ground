import jwt from 'jsonwebtoken';
import { HttpError } from './errors.js';
import { isUuid } from './policy.js';

/**
 * Xác thực JWT (cùng định dạng với hệ thống hiện có: { sub, tokenUse: 'access' }).
 * Đặt sân không lưu người dùng: chỉ cần biết mã người gọi (sub).
 * Quyền chủ sân được kiểm tra bằng cách hỏi dịch vụ Chủ sân (xem owner-client.js).
 */
export function requireAuth(secret, { owner, role } = {}) {
  return async (req, _res, next) => {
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
    } catch {
      next(new HttpError(401, 'Access token không hợp lệ hoặc đã hết hạn', 'UNAUTHENTICATED'));
      return;
    }
    try {
      if (owner) {
        const current = await owner.getSession(token);
        if (role && !current.roles.includes(role)) throw new HttpError(403, 'Bạn không có quyền thực hiện thao tác này', 'FORBIDDEN');
        Object.assign(req.user, current);
      }
      next();
    } catch (error) { next(error); }
  };
}
