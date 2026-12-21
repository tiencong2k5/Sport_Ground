# Sport Ground

Khung monorepo cho website đặt lịch sân thể thao:

- `fe/`: SPA React + TypeScript + Vite.
- `be/`: NestJS REST API, Prisma và PostgreSQL.
- Backend dùng JWT Bearer token; `JwtAuthGuard` bảo vệ các API cần đăng nhập.

## Hệ thống microservices (bài tập lớn)

Chạy cả hệ thống (API Gateway, dịch vụ Đặt sân, dịch vụ Chủ sân, mỗi dịch vụ một DB riêng) bằng một lệnh:

```powershell
docker compose up --build
```

Điểm vào duy nhất: API Gateway `http://localhost:8080`.

- Đặt sân, Gateway, Docker Compose: `docs/booking-service.md`
- Chủ sân: `docs/owner-service.md`

## Giao diện qua Gateway và deploy

Giao diện hiện tại gọi Gateway 8080 khi chạy Vite. Sau khi các service healthy, chạy `npm --prefix fe ci` rồi `npm --prefix fe run dev`. Muốn đăng nhập tài khoản demo, cấu hình `WEB_DEMO_PASSWORD` riêng trước khi seed; không có mật khẩu demo mặc định.

Kiến trúc, phần bổ sung so với báo cáo, cấu hình Railway/Vercel và giới hạn hiện tại: [Hướng dẫn triển khai](docs/deploy-gateway-web.md). Kết quả chạy thử: [QA tích hợp](docs/qa/gateway-web-verification.md).

## Yêu cầu

- Node.js 22 trở lên và npm.
- Docker Desktop (hoặc PostgreSQL 17 chạy cục bộ).

## Chạy bản monolith cũ (tùy chọn)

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
   Mật khẩu mặc  định : DemoPass123

   Vite chuyển tiếp `/api` đến backend. Mở `http://localhost:5173`.

## API khởi tạo

| Method | Endpoint | Mô tả | Xác thực |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Kiểm tra API | Không |
| `POST` | `/api/v1/auth/register` | Tạo tài khoản và nhận JWT | Không |
| `POST` | `/api/v1/auth/login` | Đăng nhập và nhận JWT | Không |
| `GET` | `/api/v1/fields` | Danh sách sân đang hoạt động | Không |
| `GET` | `/api/v1/fields/search` | Tìm sân theo môn, khu vực và giờ trống | Không |
| `GET` | `/api/v1/fields/filters` | Tùy chọn bộ môn và khu vực | Không |
| `GET` | `/api/v1/fields/:id` | Chi tiết sân | Không |
| `GET` | `/api/v1/fields/:id/availability` | Lịch trống theo giờ mở cửa và giá đã cấu hình | Không |
| `GET` | `/api/v1/fields/:id/reviews` | Danh sách đánh giá hiển thị | Không |
| `GET` | `/api/v1/bookings` | Lịch sử đặt sân có lọc và phân trang | CUSTOMER |
| `POST` | `/api/v1/bookings` | Tạo đơn đặt, kiểm tra trùng khung giờ | CUSTOMER |
| `POST` | `/api/v1/bookings/holds` | Giữ khung giờ trong 5 phút | CUSTOMER |
| `POST` | `/api/v1/bookings/holds/:id/confirm` | Chuyển lượt giữ chỗ thành đơn chờ xác nhận | CUSTOMER |
| `DELETE` | `/api/v1/bookings/holds/:id` | Bỏ lượt giữ chỗ | CUSTOMER |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Hủy đơn trong thời hạn cho phép | CUSTOMER |
| `POST` | `/api/v1/reviews` | Đánh giá đơn đã hoàn thành | CUSTOMER |
| `PATCH` | `/api/v1/owner/bookings/:id/complete` | Đánh dấu đơn đã xác nhận là hoàn thành sau giờ chơi | OWNER |
| `POST` | `/api/v1/auth/refresh` | Cấp access/refresh token mới | Không |
| `GET` | `/api/v1/auth/me` | Thông tin tài khoản trong phiên hiện tại | Có |
| `GET` | `/api/v1/admin/dashboard` | Số liệu tổng quan toàn hệ thống | ADMIN |
| `GET` | `/api/v1/admin/owners` | Danh sách chủ sân và số cụm sân | ADMIN |
| `GET` | `/api/v1/admin/users?search=` | Tìm khách hàng theo tên, email, số điện thoại | ADMIN |
| `GET` | `/api/v1/admin/users/:userId` | Thông tin và hoạt động gần đây của tài khoản | ADMIN |
| `PATCH` | `/api/v1/admin/users/:userId/status` | Khóa/mở khóa tài khoản | ADMIN |
| `PATCH` | `/api/v1/admin/owners/:ownerId/fields/restore` | Khôi phục các sân đã tạm ngừng do khóa tài khoản | ADMIN |
| `GET` | `/api/v1/admin/owner-applications` | Danh sách hồ sơ chủ sân | ADMIN |
| `PATCH` | `/api/v1/admin/owner-applications/:applicationId` | Duyệt/từ chối hồ sơ | ADMIN |
| `GET` | `/api/v1/admin/complaints` | Danh sách khiếu nại | ADMIN |
| `GET` | `/api/v1/admin/complaints/:complaintId` | Chi tiết, Booking, bằng chứng, tin nhắn và lịch sử | ADMIN |
| `PATCH` | `/api/v1/admin/complaints/:complaintId` | Phân công, cập nhật trạng thái và kết luận | ADMIN |
| `POST` | `/api/v1/admin/complaints/:complaintId/messages` | Trao đổi hoặc yêu cầu một bên bổ sung thông tin | ADMIN |
| `GET` | `/api/v1/complaints` | Danh sách khiếu nại của khách/chủ sân liên quan | CUSTOMER, OWNER |
| `POST` | `/api/v1/complaints` | Khách gửi khiếu nại gắn với đơn đặt | CUSTOMER |
| `POST` | `/api/v1/complaints/:complaintId/messages` | Phản hồi và đính kèm bằng chứng qua URL | CUSTOMER, OWNER |
| `GET` / `POST` | `/api/v1/owner/account-appeals` | Xem/gửi kháng nghị khi tài khoản chủ sân bị khóa | Chủ sân bị khóa |

Gửi token trong header `Authorization: Bearer <accessToken>`. API được chia theo feature module; thêm module nghiệp vụ mới trong `be/src` và feature tương ứng trong `fe/src/features`.

## Đăng nhập theo vai trò

- Dùng chung một trang `http://localhost:5173/login`; sau khi đăng nhập, hệ thống chuyển tự động theo role trong tài khoản (`ADMIN`, `OWNER`, `CUSTOMER`).
- Khách hàng có thể đăng ký ngay trên trang đăng nhập. Đăng ký chủ sân từ liên kết ở đó; hồ sơ mới cần Admin duyệt trước khi quản lý sân.
- Các đường dẫn `/admin`, `/owner` và `/customer` vẫn hoạt động trực tiếp; nếu tài khoản đã đăng nhập nhưng vào nhầm khu vực, hệ thống chuyển về trang đúng role.
- Không có đăng ký Admin công khai.
- API kiểm tra trạng thái tài khoản và nạp role hiện hành từ database ở mỗi request. Chủ sân `LOCKED` vẫn đăng nhập được để xem lý do và gửi kháng nghị; mọi API quản lý sân/đơn vẫn bị từ chối. Refresh/access token cũ bị vô hiệu hóa khi khóa hoặc mở khóa nhờ `tokenVersion`.
- Backend phát hành access token 1 giờ và refresh token 7 ngày (có thể cấu hình qua `JWT_EXPIRES_IN` và `JWT_REFRESH_EXPIRES_IN`). Refresh token không được lưu riêng trên server; đăng xuất xóa token phía trình duyệt.
- Cấp ADMIN cho một email đã đăng ký bằng một tài khoản quản trị database đáng tin cậy; ví dụ câu lệnh dưới đây chỉ chạy thủ công với email bạn kiểm soát:

  ```sql
  INSERT INTO "UserRole" ("id", "userId", "roleId")
  SELECT gen_random_uuid(), u."id", r."id"
  FROM "User" u
  JOIN "Role" r ON r."name" = 'ADMIN'
  WHERE u."email" = 'admin@example.com'
  ON CONFLICT ("userId", "roleId") DO NOTHING;
  ```

- Trang chủ giữ bố cục nền tảng ban đầu. Luồng tìm sân, đặt sân và lịch sử của khách nằm trong khu vực khách sau đăng nhập.
- Trang Admin có dashboard tổng quan, quản lý chủ sân/khách hàng, xem hoạt động tài khoản, duyệt hoặc từ chối hồ sơ (bắt buộc nêu lý do), khóa/mở khóa và xử lý khiếu nại. Các API đều được giới hạn bằng JWT + role `ADMIN`; khóa tài khoản không xóa dữ liệu lịch sử.
- Khi Admin khóa chủ sân, lý do/thời điểm và người thực hiện được lưu trong hồ sơ cùng `UserStatusHistory`; hệ thống tăng `tokenVersion`, tạo thông báo và đặt các sân đang hoạt động thành `isActive=false` với cờ `ownerSuspended=true`. Các Booking đã xác nhận và BookingSlot không bị xóa/hủy; Admin xem danh sách lịch sắp tới trong chi tiết chủ sân. Sau khi mở khóa, Admin chủ động khôi phục sân từ chi tiết tài khoản.
- Khiếu nại theo luồng `OPEN → IN_PROGRESS → WAITING_RESPONSE → IN_PROGRESS → RESOLVED → CLOSED`. Trạng thái và thao tác được ghi ở `ComplaintHistory`; trao đổi/bằng chứng dạng URL ở `ComplaintMessage`. Admin lọc theo trạng thái, ngày, loại và người phụ trách, xem Booking/khách/chủ sân, phân công, yêu cầu phản hồi và ghi kết luận. Chưa có Payment/Refund nên không có hoàn tiền tự động.
- Doanh thu trên dashboard Admin là tổng `totalPrice` của các đơn `CONFIRMED` và `COMPLETED`; đơn chờ duyệt, từ chối hoặc hủy không được tính.
- Khách hàng tìm sân trong khu vực khách, mở chi tiết để xem lịch trống theo giờ hoạt động thực tế, chọn tối đa 4 khung liên tiếp, giữ chỗ 5 phút, gửi đơn và xem/hủy lịch sử.
- Giá và khả năng đặt được kiểm tra lại trong backend. Tạo đơn và giữ chỗ chạy trong transaction `Serializable`; lịch bị chiếm giữa lúc tải lưới và gửi yêu cầu trả `409 Conflict`. Giữ chỗ dùng bảng `BookingHold` sẵn có; không thay schema Prisma Neon.
- Đơn `PENDING` hủy được trước giờ chơi; đơn `CONFIRMED` hủy được khi còn ít nhất 2 giờ. Chủ sân đánh dấu hoàn thành sau giờ chơi; chỉ đơn đã hoàn thành mới được đánh giá. Dữ liệu đánh giá gắn với `complexId` theo schema hiện tại.
- Cách thử chống đặt trùng: đăng nhập hai tài khoản khách trong hai phiên trình duyệt, mở cùng sân/khung giờ và giữ chỗ gần như đồng thời. Chỉ một yêu cầu nhận giữ chỗ; yêu cầu còn lại nhận `409`. Khi xác nhận đặt thành công, thử gửi giữ chỗ cho khung giờ đó lần nữa và xác nhận phản hồi `409`.
- Chạy kiểm thử biên về chính sách đặt/hủy và tính giá bằng `cd be; npm run test:booking` (bao gồm qua nửa đêm, giá cuối tuần/giờ vàng, giới hạn khung và mốc hủy đúng 2 giờ).
- Email đặt sân, xác nhận/từ chối và hủy đơn được gọi sau khi transaction database commit. Để bật gửi thật, cấu hình `RESEND_API_KEY` và `EMAIL_FROM` trong môi trường backend; nếu chưa cấu hình, thao tác đặt sân vẫn hoạt động và backend ghi cảnh báo rõ ràng.

## Cấu trúc frontend

```text
fe/src/
  features/
    auth/       # API và lưu token phiên
    bookings/   # Tạm giữ chỗ, lịch sử, hủy đặt
    fields/     # Tìm sân, chi tiết và lưới lịch trống
    reviews/    # Gửi và xem đánh giá
    schedule/   # Lưới lịch dùng chung cho khách và chủ sân
  lib/          # API client dùng chung
```

Prisma quản lý 20 bảng theo `be/prisma/schema.prisma`, bao gồm tài khoản/roles,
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
Migration `20261208010000_account_lock_complaint_workflow` bổ sung lịch sử trạng thái tài khoản,
metadata khóa, phiên bản token, loại khiếu nại và cờ tạm ngừng sân; có thể áp dụng bằng
`npm run db:deploy` từ thư mục `be`. Bản SQL tương ứng nằm tại
`database/migrations/006_account_lock_complaint_workflow.sql` nếu nhóm đang áp dụng migration thủ công.

> Cấu hình trong `.env.example` và Docker Compose chỉ dành cho phát triển cục bộ. Khi triển khai, dùng secret riêng, HTTPS và cân nhắc chuyển JWT sang cookie `HttpOnly`, `Secure`, `SameSite`.
