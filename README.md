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

## API

| Method | Endpoint | Mô tả | Xác thực |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Kiểm tra API | Không |
| `POST` | `/api/v1/auth/register` | Tạo tài khoản và nhận JWT | Không |
| `POST` | `/api/v1/auth/login` | Đăng nhập và nhận JWT | Không |
| `GET` | `/api/v1/fields` | Danh sách sân đang hoạt động | Không |
| `GET` | `/api/v1/fields/search` | Tìm sân: `sportType`, `area`, `date`, `startTime`, `endTime`, `quantity` | Không |
| `GET` | `/api/v1/fields/filters` | Danh sách môn thể thao và khu vực để gợi ý bộ lọc | Không |
| `GET` | `/api/v1/fields/:id` | Chi tiết sân (ảnh, giá, điểm đánh giá) | Không |
| `GET` | `/api/v1/fields/:id/availability` | Lịch trống dạng lưới ngày × khung giờ (`from`, `days`) | Không |
| `GET` | `/api/v1/fields/:id/reviews` | Đánh giá của sân (`page`, `limit`) | Không |
| `GET` | `/api/v1/bookings` | Lịch sử đặt sân (`scope`, `status`, `page`, `limit`) | Có |
| `POST` | `/api/v1/bookings` | Đặt sân trực tiếp kèm thông tin liên hệ | Có |
| `POST` | `/api/v1/bookings/holds` | Giữ chỗ tạm 5 phút cho các khung đã chọn | Có |
| `POST` | `/api/v1/bookings/holds/:id/confirm` | Gửi form đặt sân cho chỗ đang giữ | Có |
| `DELETE` | `/api/v1/bookings/holds/:id` | Bỏ giữ chỗ | Có |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Hủy đặt theo quy định | Có |
| `POST` | `/api/v1/reviews` | Đánh giá sân sau khi chơi | Có |

Gửi token trong header `Authorization: Bearer <accessToken>`. API được chia theo feature module; thêm module nghiệp vụ mới trong `be/src` và feature tương ứng trong `fe/src/features`.

## Quy định đặt sân (mục 1)

- Sân mở cửa 05:00–23:00, mỗi khung 60 phút (giờ Việt Nam). Mỗi đơn gồm 1–4 khung liên tiếp trong cùng một ngày.
- Chống đặt trùng 2 lớp: kiểm tra trong transaction `Serializable` và exclusion constraint `Booking_no_overlap` (extension `btree_gist`) ở PostgreSQL.
- Giữ chỗ: chọn khung giờ sẽ giữ chỗ 5 phút (`HOLD`); gửi form trong thời gian đó thì đơn chuyển sang `PENDING` chờ chủ sân xác nhận. Chỗ giữ hết hạn được bỏ qua khi kiểm tra trùng và được dọn mỗi phút.
- Hủy đặt: đơn `PENDING` hủy được trước giờ chơi; đơn `CONFIRMED` phải hủy trước ít nhất 2 giờ.
- Đánh giá: mỗi đơn `CONFIRMED` đã chơi xong được đánh giá 1 lần (1–5 sao).

Dữ liệu mẫu để thử: `npm run db:seed:fields` (trong `be/`). Unit test logic khung giờ / quy định: `npm test`.

## Cấu trúc frontend

```text
fe/src/
  features/
    auth/       # API, phiên đăng nhập, form đăng nhập nhanh
    bookings/   # form đặt sân, giữ chỗ, lịch sử và hủy đơn
    fields/     # tìm kiếm, chi tiết sân, lưới lịch trống
    reviews/    # đánh giá sân
  lib/          # API client, router hash, định dạng dùng chung
```

Database hiện có `User`, `SportField`, `Booking`, `Review`. Tạo migration mới bằng `npm run db:migrate -- --name <ten_migration>`. Prisma 7 dùng PostgreSQL driver adapter (`pg`).

> Cấu hình trong `.env.example` và Docker Compose chỉ dành cho phát triển cục bộ. Khi triển khai, dùng secret riêng, HTTPS và cân nhắc chuyển JWT sang cookie `HttpOnly`, `Secure`, `SameSite`.
