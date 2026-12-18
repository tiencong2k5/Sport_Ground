# Dịch vụ Chủ sân (bản tối thiểu của Tuyến)

## Phạm vi và ranh giới
- Dịch vụ NestJS chạy riêng, có tiến trình HTTP, PostgreSQL/volume riêng, API và cấu hình riêng. Code dùng lại nghiệp vụ Chủ sân đang có để giữ cách kiểm tra dữ liệu và quyền sở hữu.
- Owner quản lý cụm sân, sân, giờ hoạt động, quy tắc giá; báo giá nội bộ chỉ kiểm giờ/khóa bảo trì và tính giá. Booking giữ trách nhiệm kiểm tra trùng lịch, hold, đơn, vòng đời và giao dịch. Không truy cập DB Booking. API cũ và giao diện cũ không bị sửa/thay tuyến.
- DB Owner dùng lại schema/migration hiện có để tương thích Prisma; một số bảng cũ được tạo nhưng không thuộc phạm vi sử dụng của service. Tài khoản OWNER đã duyệt trong DB Owner là dữ liệu riêng; đồng bộ danh tính từ hệ thống thật là việc tích hợp sau, chưa tự động. Bản demo có fixture cục bộ tùy chọn. Không tự đồng bộ dữ liệu sân từ DB cũ.
- Không triển khai Gateway, Booking service, chuyển tuyến frontend, xử lý liên dịch vụ, thử lỗi hoặc số đo thay nhóm. Các tính năng đặt sân, duyệt chủ sân, doanh thu, tạo/xóa sân và ảnh hiện vẫn do ứng dụng cũ phục vụ.

## Chạy cục bộ
1. Mở Docker Desktop. Trong thư mục dự án, tạo tệp `.env.owner.local` (Git bỏ qua `.env.*`) với ba biến dưới đây. Tạo 3 giá trị khác nhau đủ dài, chỉ dùng chữ/số để mật khẩu ghép thành URL không cần mã hóa.
   - `OWNER_DB_PASSWORD`: mật khẩu DB demo.
   - `OWNER_JWT_SECRET`: tối thiểu 24 ký tự, chỉ dùng trong demo.
   - `OWNER_SERVICE_TOKEN`: tối thiểu 24 ký tự, chia sẻ qua cấu hình riêng giữa dịch vụ nội bộ, không đưa vào frontend.
2. `docker compose --env-file .env.owner.local -f docker-compose.owner.yml up --build -d`
3. `docker compose --env-file .env.owner.local -f docker-compose.owner.yml ps`; mở `http://localhost:3012/api/v1/health` và `http://localhost:3012/api/v1/openapi.json`.
4. (Tùy chọn) Tạo dữ liệu test cục bộ:
   `docker compose --env-file .env.owner.local -f docker-compose.owner.yml exec -T -e OWNER_ALLOW_DEMO_FIXTURE=1 owner-service node dist/be/src/owner/standalone/demo-fixture.js`.
   Sao chép `venueId`, `fieldId` và access token có hạn 1 giờ vào biến cục bộ của Postman. Không đưa token vào báo cáo/commit. Fixture không được chấp nhận trên host DB từ xa hoặc DB tên khác.
5. Với dự án chạy không qua Docker, đặt `OWNER_DATABASE_URL`, `OWNER_JWT_SECRET`, `OWNER_SERVICE_TOKEN` riêng; chạy từ `be`: `npx prisma generate --config prisma.owner.config.ts`, `npx prisma migrate deploy --config prisma.owner.config.ts`, `npx tsc -p tsconfig.json --incremental false`, `node dist/be/src/owner/standalone/main.js`. Đừng dùng DB thật hoặc DB chung của website. Mặc định bind 127.0.0.1; cấu hình container bind riêng.
6. Dừng: `docker compose --env-file .env.owner.local -f docker-compose.owner.yml down` (giữ volume).

## API
Tất cả dưới `/api/v1`. `/owner/*` yêu cầu bearer JWT của OWNER đã duyệt; quyền sở hữu không hợp lệ trả 404. Kiểm tra body và tham số theo DTO thật. Tài liệu máy đọc: `GET /openapi.json`.

| Phương thức và đường dẫn | Tác vụ |
|---|---|
| GET /owner/venues | Liệt kê cụm sân thuộc chủ |
| GET, PATCH /owner/venues/:venueId | Xem hoặc cập nhật thông tin cụm |
| PUT /owner/venues/:venueId/hours | Cập nhật giờ cho đủ 7 ngày |
| GET /owner/venues/:venueId/fields | Liệt kê sân con |
| GET /owner/fields/:fieldId | Xem một sân |
| GET, PUT /owner/fields/:fieldId/price-rules | Xem/thay quy tắc giá |
| GET /owner/fields/:fieldId/price-quote | Tính giá theo khoảng thời gian |
| GET /health | Kiểm tra DB (200/503) |

### Bàn giao cho Booking
- `GET /internal/owner/fields/:fieldId/operational-quote?startAt=...&endAt=...`, header `X-Owner-Service-Token`. Thời gian ISO 8601 có offset, làm tròn tới phút; một ngày hoạt động theo giờ Việt Nam; khoảng kết thúc được phép đúng nửa đêm tiếp theo nếu giờ mở cửa cho phép. Encode ký tự + khi tạo URL.
- 200 trả `fieldId`, `startAt`, `endAt`, `slotMinutes`, `totalPrice`, `segments`. 400 dữ liệu không hợp lệ, 401 token sai, 404 sân không còn hoạt động/không tồn tại, 409 lịch không thể sử dụng (đã qua giờ, ngoài giờ, lệch khung hoặc khóa bảo trì).
- Đây **không phải xác nhận còn chỗ**, không giữ slot, không tạo giao dịch. Booking tự chống trùng trong DB Booking và cần chốt lại kiểm tra khi xác nhận hold. Tránh mở định tuyến nội bộ này qua gateway công khai. Không retry thao tác tạo đơn/hold khi chưa có idempotency.
- Nếu Owner chậm hoặc dừng, Booking cần timeout, không tạo mới giữ chỗ khi chưa nhận báo giá/kiểm tra, kiểm chứng bằng kiểm thử liên dịch vụ sau khi tích hợp.

## Đề xuất 5 ca Postman riêng của Tuyến
1. Health 200, đúng `service=owner`; 2. danh sách cụm với token fixture 200, có mã cụm; 3. chi tiết sân đúng chủ 200; 4. thiếu token 401; 5. PUT giờ chỉ có 1 ngày 400. Chạy thêm quote với trường hợp mở/đóng và khung lệch nếu muốn. Không dùng các ca này thay cho 10 ca Postman tích hợp của nhóm.

## Kiểm tra nhanh không dùng DB
Trong thư mục gốc: `node be/scripts/test-owner-standalone.cjs --regression`. Tám ca HTTP dùng server NestJS thật ở loopback nhưng giả lập dữ liệu/đầu ra nghiệp vụ; 26 ca hồi quy dùng mã test dự án gốc. Các ca này không xác thực migration/container, PostgreSQL thật hay luồng liên dịch vụ. Kiểm tra TypeScript: `node be/node_modules/typescript/bin/tsc -p be/tsconfig.json --noEmit --incremental false`.
Bộ ca có thể nhập thẳng: `docs/owner-service.postman_collection.json`. Điền token fixture bằng biến cục bộ Postman, không cập nhật collection dùng chung bằng token.
### Kết quả đã kiểm tra trên laptop
- Windows: biên dịch TypeScript thành công; NestJS dựng module chạy riêng; 34/34 ca đạt (8 ca HTTP loopback mô phỏng phụ thuộc + 26 ca hồi quy).
- Docker Desktop: ảnh Owner build thành công, áp dụng đủ 4 migration vào PostgreSQL Owner cục bộ, healthcheck đạt. Smoke HTTP 6/6: health/DB, danh sách cụm và chi tiết sân thuộc tài khoản demo, yêu cầu không token trả 401, lịch giờ sai trả 400, báo giá nội bộ 120.000 đồng cho khung 60 phút. Đã dừng stack thử nghiệm.
- Smoke gọi API trực tiếp (không tính là đã chạy Postman hoặc kiểm thử liên dịch vụ). Chưa có minh chứng Booking, Gateway, 10 ca Postman tích hợp hoặc hai thí nghiệm lỗi của cả nhóm.