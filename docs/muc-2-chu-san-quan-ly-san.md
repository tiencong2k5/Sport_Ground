# Mục 2 – Chủ sở hữu & Quản lý sân: nghiên cứu và kế hoạch

Nhánh: `tuyen/stadium_owners_managers` (tách từ `main`, commit `c3f140b init repo`).

## 0. Phạm vi: chỉ làm mục 2

Dự án có 3 mục: **1 – Booking & Khách hàng**, **2 – Chủ sở hữu & Quản lý sân** (phần của mình), **3 – Admin**. Chỉ viết code cho mục 2; những chỗ mục 2 cần thay đổi ở mục 1/3 thì gửi yêu cầu cho bạn phụ trách, không tự sửa.

| Mình làm (mục 2) | Nhờ mục 1 | Nhờ mục 3 |
| --- | --- | --- |
| Form + API đăng ký chủ sân, màn "chờ duyệt" | Đổi điều kiện chống trùng thành `status in [PENDING, CONFIRMED]` | Thêm vai trò `OWNER` vào `UserRole` |
| Cụm sân, sân con, giờ mở/đóng cửa, khung giờ | Khi tạo booking: gọi `AvailabilityService` (giờ mở cửa, khóa bảo trì) và lưu `totalPrice` từ `PricingService` | `RolesGuard` / `@Roles` dùng chung |
| Bảng giá, giờ vàng, cuối tuần (`PricingService`) | Hiển thị giá + lưới lịch từ API mục 2 | Màn hình admin duyệt/từ chối `OwnerProfile` |
| Khóa lịch bảo trì (`AvailabilityService`) | | Router + layout chung FE (nếu mục 3 phụ trách tích hợp) |
| Xác nhận/từ chối đơn, lịch từng sân | | |
| Thống kê doanh thu ngày/tháng | | |

Mục 2 vẫn cần các model mới trong `schema.prisma` (file dùng chung) → gửi đề xuất ở phần 3 cho nhóm duyệt trước khi tạo migration.

## 1. Hiện trạng repo

| Phần | Công nghệ | Đã có |
| --- | --- | --- |
| `be/` | NestJS 11, Prisma 7 (adapter `pg`), PostgreSQL 17, JWT (passport-jwt), class-validator | `auth` (register/login), `users`, `fields` (GET list/detail), `bookings` (GET của tôi, POST có chống trùng bằng transaction Serializable), `health` |
| `fe/` | React 19, Vite 8, TypeScript | Chỉ có trang giới thiệu `App.tsx` và các file API (`auth`, `fields`, `bookings`). **Chưa có router, chưa có thư viện UI, chưa có trang nghiệp vụ.** |

Schema hiện tại (`be/prisma/schema.prisma`):

- `User { role: USER | ADMIN }` – **chưa có vai trò OWNER**.
- `SportField { name, sportType, location, description, pricePerHour, isActive }` – một bảng phẳng, **không có khái niệm cụm sân, không có chủ sở hữu**, chỉ một giá/giờ cố định.
- `Booking { startAt, endAt (timestamptz), status: PENDING | CONFIRMED | CANCELLED }` – **không lưu giá tiền**, chưa có trạng thái "từ chối".

Hạ tầng còn thiếu mà mục 2 cần: guard phân quyền theo vai trò (`RolesGuard`/`@Roles`), router phía FE, layout trang quản trị.

## 2. Những điểm phải thống nhất với nhóm (quan trọng)

Mục 2 đụng vào các file dùng chung, nên cần chốt trước khi code để tránh xung đột migration/merge:

1. **Vai trò OWNER** – mục 3 (Admin) làm "phân quyền 3 vai trò". Đề xuất enum `UserRole { USER, OWNER, ADMIN }` (giữ `USER` = Customer để không phá code hiện có) và một `RolesGuard` dùng chung. Ai viết guard trước thì người kia dùng lại.
2. **Cụm sân → sân con** – mục 1 đang tìm kiếm/đặt theo `SportField`. Đề xuất **giữ `SportField` làm "sân con"** và thêm model cha `Venue` (cụm sân). Như vậy `Booking.fieldId` và API `/fields` của mục 1 vẫn giữ nguyên, chỉ cần `include: { venue: true }` để lấy khu vực/ảnh.
3. **Trạng thái đơn** – thêm `REJECTED` (chủ sân từ chối). Kiểm tra trùng lịch của mục 1 hiện lọc `status: { not: CANCELLED }` → phải đổi thành `status: { in: [PENDING, CONFIRMED] }`, nếu không đơn bị từ chối vẫn chiếm chỗ.
4. **Giá và khóa bảo trì ảnh hưởng tới đặt sân** – mục 1 khi tạo booking phải: (a) nằm trong giờ mở cửa, (b) không trùng lịch bảo trì, (c) lưu `totalPrice` tính từ bảng giá. Đề xuất mục 2 cung cấp `AvailabilityService` + `PricingService` export ra để `BookingsService` gọi.
5. **Múi giờ** – giờ mở cửa và khung giá là giờ địa phương. Cố định `Asia/Ho_Chi_Minh` (UTC+7) cho mọi phép tính ở backend; DB vẫn lưu `timestamptz`.
6. **Duyệt chủ sân** – mục 3 làm màn hình duyệt; mục 2 làm form đăng ký và trạng thái chờ duyệt. Cần chốt chung model `OwnerProfile`.
7. **Một người sửa `schema.prisma` tại một thời điểm** – nên gộp các thay đổi schema của cả nhóm thành một PR/migration đầu tiên.

## 3. Thiết kế dữ liệu đề xuất

```prisma
enum UserRole { USER OWNER ADMIN }
enum OwnerStatus { PENDING APPROVED REJECTED }
enum BookingStatus { PENDING CONFIRMED REJECTED CANCELLED COMPLETED }
enum DayType { WEEKDAY WEEKEND }

model OwnerProfile {              // Đăng ký chủ sân (admin duyệt ở mục 3)
  userId       String      @id @db.Uuid
  user         User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  businessName String
  phone        String
  address      String
  status       OwnerStatus @default(PENDING)
  rejectReason String?
  reviewedAt   DateTime?
  createdAt    DateTime    @default(now())
}

model Venue {                     // Cụm sân
  id           String   @id @default(uuid()) @db.Uuid
  ownerId      String   @db.Uuid
  owner        User     @relation(fields: [ownerId], references: [id])
  name         String
  address      String
  district     String   // khu vực – mục 1 lọc theo trường này
  city         String
  phone        String?
  description  String?
  imageUrls    String[]
  slotMinutes  Int      @default(60)   // độ dài 1 khung giờ: 30 / 60 / 90
  isActive     Boolean  @default(true)
  fields       SportField[]
  hours        VenueOperatingHour[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  @@index([ownerId])
  @@index([city, district])
}

model VenueOperatingHour {        // Giờ mở/đóng cửa theo thứ trong tuần
  venueId     String  @db.Uuid
  venue       Venue   @relation(fields: [venueId], references: [id], onDelete: Cascade)
  dayOfWeek   Int     // 0 = CN ... 6 = T7
  openMinute  Int     // 360 = 06:00
  closeMinute Int     // 1380 = 23:00
  isClosed    Boolean @default(false)
  @@id([venueId, dayOfWeek])
}

model SportField {                // Sân con (Sân 1, Sân 2...) – giữ tên cũ
  id           String   @id @default(uuid()) @db.Uuid
  venueId      String   @db.Uuid
  venue        Venue    @relation(fields: [venueId], references: [id], onDelete: Cascade)
  name         String   // "Sân 1"
  sportType    String   // bóng đá 5, 7, cầu lông...
  description  String?
  pricePerHour Int      // giá mặc định khi không khớp quy tắc nào
  isActive     Boolean  @default(true)
  priceRules   PriceRule[]
  blocks       FieldBlock[]
  bookings     Booking[]
  // bỏ `location` – dùng venue.address/district
}

model PriceRule {                 // Bảng giá theo giờ, giờ vàng, cuối tuần
  id           String   @id @default(uuid()) @db.Uuid
  fieldId      String   @db.Uuid
  field        SportField @relation(fields: [fieldId], references: [id], onDelete: Cascade)
  dayType      DayType
  startMinute  Int
  endMinute    Int
  pricePerHour Int
  label        String?  // "Giờ vàng"
  @@index([fieldId, dayType])
}

model FieldBlock {                // Khóa lịch bảo trì
  id        String   @id @default(uuid()) @db.Uuid
  fieldId   String   @db.Uuid
  field     SportField @relation(fields: [fieldId], references: [id], onDelete: Cascade)
  startAt   DateTime @db.Timestamptz(3)
  endAt     DateTime @db.Timestamptz(3)
  reason    String?
  createdAt DateTime @default(now())
  @@index([fieldId, startAt, endAt])
}

// Booking: thêm
//   totalPrice   Int
//   rejectReason String?
//   decidedAt    DateTime?
```

Ghi chú:

- Lưu giờ dạng **số phút từ 0h** (`Int`) cho dễ so sánh và tính khung giờ, thay vì chuỗi `"HH:mm"`.
- "Giờ vàng" và "cuối tuần" chỉ là các `PriceRule` có `label`/`dayType` khác nhau — không cần bảng riêng. Nếu muốn ngày lễ, thêm `DayType.HOLIDAY` + bảng ngày lễ (nâng cao).
- Validate ở service: các `PriceRule` cùng `fieldId + dayType` không được chồng giờ; `closeMinute > openMinute`; khung giá nằm trong giờ mở cửa.
- Repo chưa có dữ liệu thật (chỉ migration init), nên có thể đổi schema thẳng bằng migration mới, không cần chuyển dữ liệu.

## 4. Logic nghiệp vụ chính

**Tính giá** (`PricingService.quote(fieldId, startAt, endAt)`): chuyển về giờ VN, cắt khoảng đặt thành từng đoạn theo ranh giới các `PriceRule` của ngày đó (WEEKDAY/WEEKEND), mỗi đoạn × giá/giờ của rule khớp (không khớp thì dùng `pricePerHour` mặc định), cộng lại. Mục 1 dùng cùng hàm này để hiển thị giá trên lưới lịch.

**Khung giờ hoạt động** (`AvailabilityService.getSlots(fieldId, date)`): từ `VenueOperatingHour` của thứ đó + `slotMinutes` sinh ra danh sách khung giờ; đánh dấu từng khung là `available | booked | pending | blocked` dựa trên `Booking` (PENDING/CONFIRMED) và `FieldBlock`. Đây chính là dữ liệu cho "lịch trống dạng lưới" của mục 1 và "theo dõi lịch đặt" của mục 2.

**Khóa bảo trì**: khi tạo block, nếu đã có booking CONFIRMED/PENDING trùng giờ → trả `409` kèm danh sách đơn bị ảnh hưởng (hoặc tùy chọn tự từ chối các đơn đó). Kiểm tra trong transaction như `BookingsService` đang làm.

**Xác nhận / từ chối đơn**: chỉ chủ của venue chứa sân đó mới được thao tác; chỉ chuyển được từ `PENDING`. Từ chối bắt buộc có lý do. Dùng `updateMany({ where: { id, status: PENDING, field: { venue: { ownerId } } } })` để vừa kiểm quyền vừa chống hai request đồng thời.

**Doanh thu**: tổng `totalPrice` của booking `CONFIRMED`/`COMPLETED`, nhóm theo ngày hoặc tháng theo giờ VN. Prisma `groupBy` không cắt được theo ngày, nên dùng `$queryRaw`:

```sql
SELECT date_trunc('day', b."startAt" AT TIME ZONE 'Asia/Ho_Chi_Minh') AS period,
       SUM(b."totalPrice")::int AS revenue, COUNT(*)::int AS bookings
FROM "Booking" b
JOIN "SportField" f ON f.id = b."fieldId"
JOIN "Venue" v ON v.id = f."venueId"
WHERE v."ownerId" = $1 AND b.status IN ('CONFIRMED','COMPLETED')
  AND b."startAt" >= $2 AND b."startAt" < $3
GROUP BY period ORDER BY period;
```

**Quyền chủ sân**: JWT đang chứa `role`, nhưng trạng thái duyệt có thể đổi sau khi đăng nhập. Guard `OwnerApprovedGuard` nên đọc `OwnerProfile.status` từ DB (hoặc buộc đăng nhập lại sau khi được duyệt).

## 5. API backend đề xuất

Tất cả dưới `/api/v1/owner/*`, dùng `JwtAuthGuard + RolesGuard(OWNER) + OwnerApprovedGuard` (trừ đăng ký và xem trạng thái).

| Chức năng | Method & endpoint |
| --- | --- |
| Đăng ký chủ sân | `POST /auth/register-owner` (tạo User role OWNER + OwnerProfile PENDING) |
| Xem trạng thái duyệt | `GET /owner/profile` |
| Cụm sân | `GET/POST /owner/venues`, `GET/PATCH/DELETE /owner/venues/:id` |
| Giờ mở cửa + độ dài khung | `PUT /owner/venues/:id/hours` (gửi 7 ngày một lần), `PATCH /owner/venues/:id` (`slotMinutes`) |
| Sân con | `GET/POST /owner/venues/:id/fields`, `PATCH/DELETE /owner/fields/:id` |
| Bảng giá | `GET/PUT /owner/fields/:id/price-rules` (thay cả bảng), `GET /owner/fields/:id/price-quote?startAt&endAt` |
| Khóa bảo trì | `GET/POST /owner/fields/:id/blocks`, `DELETE /owner/blocks/:id` |
| Đơn đặt | `GET /owner/bookings?status&venueId&from&to`, `PATCH /owner/bookings/:id/confirm`, `PATCH /owner/bookings/:id/reject` |
| Lịch từng sân | `GET /owner/fields/:id/schedule?from&to` |
| Doanh thu | `GET /owner/revenue?groupBy=day|month&from&to&venueId` |

Cấu trúc thư mục backend (theo kiểu feature module đang dùng):

```text
be/src/
  common/roles.decorator.ts, roles.guard.ts      # nếu mục 3 chưa làm
  owner/
    owner.module.ts
    owner-profile/   (controller, service, dto)
    venues/          (venues + operating hours)
    owner-fields/    (sân con)
    pricing/         (price rules + PricingService – export cho bookings)
    blocks/          (khóa bảo trì)
    owner-bookings/  (xác nhận/từ chối, lịch)
    revenue/
  availability/      (AvailabilityService – dùng chung với mục 1)
```

## 6. Frontend đề xuất

Cần thêm `react-router-dom` (thống nhất với nhóm, chỉ một người thêm). Nếu muốn biểu đồ doanh thu: `recharts`. Thêm `'OWNER'` vào kiểu `AuthUser.role` trong `fe/src/features/auth/auth.api.ts`.

```text
fe/src/features/owner/
  owner.api.ts
  pages/
    OwnerRegisterPage.tsx       # form đăng ký + màn "đang chờ duyệt"
    VenueListPage.tsx / VenueFormPage.tsx
    VenueHoursPage.tsx          # bảng 7 ngày: mở/đóng/nghỉ + độ dài khung
    FieldsPage.tsx              # sân con của một cụm
    PriceRulesPage.tsx          # bảng giá: ngày thường / cuối tuần, giờ vàng
    BlocksPage.tsx              # khóa bảo trì
    BookingRequestsPage.tsx     # danh sách PENDING, nút Xác nhận/Từ chối
    SchedulePage.tsx            # lưới ngày × khung giờ, màu theo trạng thái
    RevenuePage.tsx             # chọn ngày/tháng, biểu đồ + bảng
  components/OwnerLayout.tsx    # sidebar menu chủ sân
```

Lưới lịch (`SchedulePage`) dùng chung dữ liệu `AvailabilityService` với lưới đặt sân của mục 1 → nên làm chung một component `SlotGrid`.

## 7. Thứ tự làm đề xuất

1. Gửi đề xuất schema (phần 3) và danh sách "nhờ mục 1/3" (phần 0) cho nhóm; khi đã chốt, viết migration cho các model của mục 2 và seed dữ liệu mẫu (1 owner, 1 venue, 2 sân, bảng giá). Trong lúc chờ `RolesGuard` của mục 3, có thể tạm kiểm tra `user.role === 'OWNER'` trong service.
2. Đăng ký chủ sân + `OwnerProfile` + guard trạng thái duyệt.
3. CRUD cụm sân, giờ mở cửa, sân con.
4. Bảng giá + `PricingService` (viết unit test cho các trường hợp vắt qua giờ vàng, cuối tuần).
5. `AvailabilityService` + khóa bảo trì; export service để mục 1 tự gọi trong `BookingsService.create`.
6. Xác nhận/từ chối đơn + lịch từng sân.
7. Thống kê doanh thu.
8. Các trang FE theo đúng thứ tự trên (mỗi bước BE xong thì làm trang tương ứng).

## 8. Lưu ý khác tìm thấy trong code hiện có

- `BookingsService.create` chưa kiểm tra: thời gian trong quá khứ, nằm trong giờ mở cửa, khớp ranh giới khung giờ, độ dài tối thiểu — cần bổ sung khi tích hợp mục 2.
- Cột `createdAt/updatedAt` là `TIMESTAMP(3)` không múi giờ, còn `startAt/endAt` là `TIMESTAMPTZ` — các cột thời gian mới của mục 2 nên dùng `@db.Timestamptz(3)` cho nhất quán với lịch đặt.
- Backend chưa có test và chưa có seed; nên thêm `prisma/seed.ts` để cả nhóm có dữ liệu chung.

## 9. Đã làm (nhánh `tuyen/stadium_owners_managers`)

**Backend** – `be/src/owner/` (đăng ký trong `app.module.ts` bằng `OwnerModule`):

| Thư mục | Nội dung |
| --- | --- |
| `registration/` | `POST /owner/register` (công khai), `GET/PUT /owner/profile` |
| `common/` | `ApprovedOwnerGuard` (role OWNER + hồ sơ APPROVED, đọc từ DB), kiểm tra quyền sở hữu, tiện ích giờ VN |
| `venues/` | CRUD cụm sân, `PUT /owner/venues/:id/hours` (7 ngày) |
| `fields/` | CRUD sân con |
| `pricing/` | Bảng giá + `PricingService.quote()` (export cho mục 1), test `price-calculator.spec.ts` |
| `availability/` | Sinh khung giờ + trạng thái; `assertBookable()` (export cho mục 1) |
| `blocks/` | Khóa lịch bảo trì, 409 nếu trùng đơn hoặc tự từ chối với `rejectConflicting` |
| `bookings/` | Danh sách đơn, xác nhận (chốt `totalPrice`), từ chối có lý do, lịch theo sân / theo cụm |
| `revenue/` | `GET /owner/revenue?groupBy=day|month`, `GET /owner/overview` |
| `dev/` | Seed dữ liệu mẫu, script duyệt chủ sân khi chưa có màn hình admin |

Schema: chỉ **thêm** (không xóa/đổi cột cũ) — migration `20261125090000_owner_management`.

**Frontend** – `fe/src/features/owner/`, mở tại `http://localhost:5173/owner` (điều hướng bằng hash `#/venues`, `#/bookings`…). `main.tsx` chỉ thêm nhánh tải cổng chủ sân khi đường dẫn bắt đầu bằng `/owner`.

## 10. Chạy thử

```powershell
docker compose up -d postgres
cd be
$env:DATABASE_URL = "postgresql://sport_ground:sport_ground@localhost:5432/sport_ground?schema=public"
npm run db:generate
npm run db:deploy
npm run db:seed:owner      # tạo chủ sân đã duyệt + cụm sân + đơn mẫu
npm run db:seed:owner:reset   # trước buổi demo: xóa cụm sân của chủ sân demo rồi tạo lại, đơn mẫu tính theo ngày hôm nay
npm run test:owner         # test tính giá / giờ VN
npm run start:dev
```

Prisma 7 không tự đọc `be/.env` khi chạy lệnh `prisma …`, nên cần đặt `DATABASE_URL` trong terminal như trên.

Tài khoản mẫu nằm ở đầu file `be/src/owner/dev/seed-owner.ts`. Chủ sân tự đăng ký sẽ ở trạng thái chờ duyệt; trong lúc mục 3 chưa có màn hình duyệt: `npm run owner:approve -- <email>`.

## 11. Cần báo cho nhóm khi merge

- **Mục 3:** đã thêm `OWNER` vào `UserRole` và model `OwnerProfile` (trạng thái `PENDING/APPROVED/REJECTED`, `rejectReason`, `reviewedAt`) — màn hình duyệt chỉ cần cập nhật bảng này. Kiểu `AuthUser.role` ở `fe/src/features/auth/auth.api.ts` nên thêm `'OWNER'`.
- **Mục 1:** đã thêm `REJECTED` vào `BookingStatus` và cột `Booking.totalPrice` (nullable). Trong `BookingsService.create` nên:
  1. đổi điều kiện chống trùng `status: { not: CANCELLED }` → `status: { in: [PENDING, CONFIRMED] }`;
  2. import `OwnerModule`, gọi `availability.assertBookable(fieldId, startAt, endAt, tx)` trong transaction;
  3. lưu `totalPrice: (await pricing.quote(fieldId, startAt, endAt)).totalPrice`.
  Lưới lịch trống của khách có thể dùng `AvailabilityService.getSchedule()`.
- `SportField.venueId` đang để nullable để không phá dữ liệu cũ; sân mới tạo qua cổng chủ sân luôn có `venueId` và `location` được điền từ địa chỉ cụm sân.
