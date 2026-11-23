# Sport Ground

Khung monorepo cho website đặt lịch sân thể thao:

- `fe/`: SPA React + TypeScript + Vite.
- `be/`: NestJS REST API, Prisma và PostgreSQL.
- Backend dùng JWT Bearer token; `JwtAuthGuard` bảo vệ các API cần đăng nhập.

## Yêu cầu

- Node.js 22 trở lên và npm.
- Docker Desktop (hoặc PostgreSQL 17 chạy cục bộ).

## Chạy lần đầu

1. Khởi động PostgreSQL:

   ```powershell
   docker compose up -d postgres
   ```

2. Tạo cấu hình môi trường backend:

   ```powershell
   Copy-Item be\.env.example be\.env
   ```

   Đổi `JWT_SECRET` thành một giá trị ngẫu nhiên dài tối thiểu 32 ký tự trước khi dùng.

3. Cài backend, sinh Prisma Client và tạo database:

   ```powershell
   cd be
   npm install
   npm run db:generate
   npm run db:deploy
   npm run start:dev
   ```

   API chạy tại `http://localhost:3000/api/v1`; kiểm tra `/health`.

4. Chạy frontend trong terminal khác:

   ```powershell
   cd fe
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

   Vite chuyển tiếp `/api` đến backend. Mở `http://localhost:5173`.

## API khởi tạo

| Method | Endpoint | Mô tả | Xác thực |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Kiểm tra API | Không |
| `POST` | `/api/v1/auth/register` | Tạo tài khoản và nhận JWT | Không |
| `POST` | `/api/v1/auth/login` | Đăng nhập và nhận JWT | Không |
| `GET` | `/api/v1/fields` | Danh sách sân đang hoạt động | Không |
| `GET` | `/api/v1/fields/:id` | Chi tiết sân | Không |
| `GET` | `/api/v1/bookings` | Danh sách lịch đặt của người dùng | Có |
| `POST` | `/api/v1/bookings` | Đặt sân, kiểm tra trùng khung giờ | Có |

Gửi token trong header `Authorization: Bearer <accessToken>`. API được chia theo feature module; thêm module nghiệp vụ mới trong `be/src` và feature tương ứng trong `fe/src/features`.

## Cấu trúc frontend

```text
fe/src/
  features/
    auth/       # API và lưu token phiên
    bookings/   # API đặt lịch
    fields/     # API sân
  lib/          # API client dùng chung
```

Database mẫu hiện có `User`, `SportField`, `Booking`. Tạo migration mới bằng `npm run db:migrate -- --name <ten_migration>`. Prisma 7 dùng PostgreSQL driver adapter (`pg`).

> Cấu hình trong `.env.example` và Docker Compose chỉ dành cho phát triển cục bộ. Khi triển khai, dùng secret riêng, HTTPS và cân nhắc chuyển JWT sang cookie `HttpOnly`, `Secure`, `SameSite`.
