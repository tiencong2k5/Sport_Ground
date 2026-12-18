// Tạo access token DEMO (hết hạn sau 2 giờ) cho Postman/kịch bản thử lỗi.
// Chỉ dùng khi chạy cục bộ. Dùng cùng JWT_SECRET với Gateway và các dịch vụ.
//   JWT_SECRET=... node scripts/demo-tokens.js
import jwt from 'jsonwebtoken';

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 24) {
  console.error('Đặt JWT_SECRET (tối thiểu 24 ký tự) giống cấu hình docker-compose');
  process.exit(1);
}

const users = {
  customerToken: 'c0000000-0000-4000-8000-000000000001',
  customer2Token: 'c0000000-0000-4000-8000-000000000002',
  // Trùng mã chủ sân trong dữ liệu mẫu của dịch vụ Chủ sân (owner demo fixture)
  ownerToken: 'a0000000-0000-4000-8000-000000000001',
};

const tokens = Object.fromEntries(
  Object.entries(users).map(([name, sub]) => [
    name,
    jwt.sign({ sub, tokenUse: 'access', tokenVersion: 0 }, secret, { algorithm: 'HS256', expiresIn: '2h' }),
  ]),
);
console.log(JSON.stringify(tokens, null, 2));
