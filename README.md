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

2. Cấu hình môi trường backend:

   ```powershell
   Copy-Item be\.env.example be\.env
   ```

   Đổi `JWT_SECRET` thành một giá trị ngẫu nhiên dài tối thiểu 32 ký tự trước khi dùng.

   Với Neon, backend đọc `.env.local` ở thư mục gốc (được Neon CLI tạo và Git bỏ qua):
   `DATABASE_URL` là URL pooled cho ứng dụng, `DATABASE_URL_UNPOOLED` là URL direct
   cho Prisma migrations. Không đưa connection string vào mã nguồn hoặc commit file môi trường.
   Dùng cùng project/branch Neon đã cấu hình cho cả nhóm; cấp connection string qua kênh
   quản lý secret của nhóm, không qua Git.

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
| `POST` | `/api/v1/auth/refresh` | Cấp access/refresh token mới | Không |
| `GET` | `/api/v1/auth/me` | Thông tin tài khoản trong phiên hiện tại | Có |
| `GET` | `/api/v1/admin/users` | Danh sách tài khoản | ADMIN |
| `PATCH` | `/api/v1/admin/users/:userId/status` | Khóa/mở khóa tài khoản | ADMIN |
| `GET` | `/api/v1/admin/owner-applications` | Danh sách hồ sơ chủ sân | ADMIN |
| `PATCH` | `/api/v1/admin/owner-applications/:applicationId` | Duyệt/từ chối hồ sơ | ADMIN |
| `GET` | `/api/v1/admin/complaints` | Danh sách khiếu nại | ADMIN |
| `PATCH` | `/api/v1/admin/complaints/:complaintId` | Cập nhật khiếu nại | ADMIN |

Gửi token trong header `Authorization: Bearer <accessToken>`. API được chia theo feature module; thêm module nghiệp vụ mới trong `be/src` và feature tương ứng trong `fe/src/features`.

## Đăng nhập theo vai trò

- Khách hàng: mở `http://localhost:5173/login?role=CUSTOMER`; có thể tạo tài khoản khách ngay tại trang này.
- Chủ sân: mở `http://localhost:5173/owner`; hồ sơ mới cần Admin duyệt trước khi quản lý sân.
- Quản trị viên: mở `http://localhost:5173/admin`. Không có đăng ký Admin công khai.
- Sau khi đăng nhập, API kiểm tra trạng thái tài khoản và nạp role hiện hành từ database ở mỗi request. Tài khoản không ở trạng thái `ACTIVE` sẽ bị từ chối.
- Backend phát hành access token 1 giờ và refresh token 7 ngày (có thể cấu hình qua `JWT_EXPIRES_IN` và `JWT_REFRESH_EXPIRES_IN`). Refresh token hiện được quản lý stateless: đăng xuất xóa token phía trình duyệt; token đã bị xóa vẫn có thể dùng đến hạn nếu bị đánh cắp. Không lưu refresh token phía server.
- Cấp ADMIN cho một email đã đăng ký bằng một tài khoản quản trị database đáng tin cậy; ví dụ câu lệnh dưới đây chỉ chạy thủ công với email bạn kiểm soát:

  ```sql
  INSERT INTO "UserRole" ("id", "userId", "roleId")
  SELECT gen_random_uuid(), u."id", r."id"
  FROM "User" u
  JOIN "Role" r ON r."name" = 'ADMIN'
  WHERE u."email" = 'admin@example.com'
  ON CONFLICT ("userId", "roleId") DO NOTHING;
  ```

- Trang Admin hỗ trợ duyệt/từ chối hồ sơ chủ sân, khóa/mở khóa tài khoản và cập nhật trạng thái khiếu nại. Các API đều được giới hạn bằng JWT + role `ADMIN`.

## Cấu trúc frontend

```text
fe/src/
  features/
    auth/       # API và lưu token phiên
    bookings/   # API đặt lịch
    fields/     # API sân
  lib/          # API client dùng chung
```

Prisma quản lý 17 bảng theo `be/prisma/schema.prisma`, bao gồm tài khoản/roles,
cụm sân, sân con, giờ hoạt động, giá, booking, giữ chỗ, đánh giá và thông báo.
Các thành viên mới dùng `npm run db:deploy` để áp dụng migrations. Với một database
đã có đúng schema baseline nhưng chưa có bảng `_prisma_migrations`, chỉ đánh dấu
baseline đã áp dụng sau khi xác nhận schema:

```powershell
npx prisma migrate resolve --applied 20261208000000_neon_baseline
```

Tạo migration trong môi trường phát triển bằng
`npm run db:migrate -- --name <ten_migration>`; không chạy `migrate dev` trực tiếp
trên branch production dùng chung. Prisma 7 dùng PostgreSQL driver adapter (`pg`).

> Cấu hình trong `.env.example` và Docker Compose chỉ dành cho phát triển cục bộ. Khi triển khai, dùng secret riêng, HTTPS và cân nhắc chuyển JWT sang cookie `HttpOnly`, `Secure`, `SameSite`.
