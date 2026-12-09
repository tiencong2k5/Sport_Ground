-- =====================================================================
-- Dữ liệu mẫu MỤC 2 – Chủ sở hữu & Quản lý sân
-- Dán toàn bộ file vào Neon > SQL Editor rồi bấm Run.
-- Chạy lại nhiều lần được: dữ liệu cố định dùng ON CONFLICT DO NOTHING,
-- đơn đặt sân tính theo ngày hiện tại (giờ Việt Nam) và có mã cố định.
--
-- Tài khoản (mật khẩu chung theo nhóm trưởng: PassDemo123)
--   chusan1.muc2@sportground.test   – chủ sân ĐÃ DUYỆT, có 2 cụm / 5 sân
--   chusan2.muc2@sportground.test   – chủ sân CHỜ DUYỆT (để test màn chờ duyệt & admin duyệt)
--   khach1.muc2@sportground.test    – khách hàng
--   khach2.muc2@sportground.test    – khách hàng
--
-- Dữ liệu kèm theo để test đủ 10 đầu việc mục 2:
--   giờ mở/đóng cửa (CN nghỉ ở cụm cầu lông), khung giờ 60/30 phút,
--   bảng giá cơ bản + giờ vàng + cuối tuần, 1 lịch bảo trì sắp tới,
--   đơn CHỜ DUYỆT sắp tới, đơn ĐÃ XÁC NHẬN 30 ngày qua (doanh thu),
--   đơn BỊ TỪ CHỐI và ĐÃ HỦY.
-- Xóa dữ liệu mẫu này: xem khối "DỌN DẸP" ở cuối file.
-- =====================================================================
BEGIN;

-- 1) Vai trò (dùng lại nếu đã có)
INSERT INTO "Role" ("id","name","description") VALUES
  (gen_random_uuid(),'OWNER','Chủ sân'),
  (gen_random_uuid(),'CUSTOMER','Khách hàng')
ON CONFLICT ("name") DO NOTHING;

-- 2) Người dùng – hash bcrypt của PassDemo123
INSERT INTO "User" ("id","email","name","phone","passwordHash","status","createdAt","updatedAt") VALUES
  ('20000000-0000-4000-8000-000000000001','chusan1.muc2@sportground.test','Nguyễn Văn Chủ Sân','0912000001','$2b$12$1HWNDFuqt.5svJoZNvGqKejLwqGjjWiHIvDELofqo4JfK1STm/.7O','ACTIVE',now() - interval '40 days',now()),
  ('20000000-0000-4000-8000-000000000002','chusan2.muc2@sportground.test','Trần Thị Chờ Duyệt','0912000002','$2b$12$1HWNDFuqt.5svJoZNvGqKejLwqGjjWiHIvDELofqo4JfK1STm/.7O','ACTIVE',now() - interval '1 day',now()),
  ('20000000-0000-4000-8000-000000000003','khach1.muc2@sportground.test','Lê Minh Khách','0912000003','$2b$12$1HWNDFuqt.5svJoZNvGqKejLwqGjjWiHIvDELofqo4JfK1STm/.7O','ACTIVE',now() - interval '35 days',now()),
  ('20000000-0000-4000-8000-000000000004','khach2.muc2@sportground.test','Phạm Thu Hà','0912000004','$2b$12$1HWNDFuqt.5svJoZNvGqKejLwqGjjWiHIvDELofqo4JfK1STm/.7O','ACTIVE',now() - interval '20 days',now())
ON CONFLICT ("email") DO NOTHING;

INSERT INTO "UserRole" ("id","userId","roleId")
SELECT gen_random_uuid(), u.id, r.id
FROM (VALUES
  ('20000000-0000-4000-8000-000000000001'::uuid,'OWNER'),
  ('20000000-0000-4000-8000-000000000002'::uuid,'OWNER'),
  ('20000000-0000-4000-8000-000000000003'::uuid,'CUSTOMER'),
  ('20000000-0000-4000-8000-000000000004'::uuid,'CUSTOMER')
) AS x(user_id, role_name)
JOIN "User" u ON u.id = x.user_id
JOIN "Role" r ON r.name = x.role_name
ON CONFLICT ("userId","roleId") DO NOTHING;

-- 3) Hồ sơ đăng ký chủ sân: 1 đã duyệt, 1 chờ duyệt
INSERT INTO "OwnerApplication"
  ("id","userId","businessName","representativeName","businessAddress","businessPhone","description","status","reviewReason","submittedAt","reviewedAt") VALUES
  ('20000000-0000-4000-8000-000000000101','20000000-0000-4000-8000-000000000001','Công ty TNHH Thể Thao Cầu Giấy','Nguyễn Văn Chủ Sân','144 Xuân Thủy, Cầu Giấy, Hà Nội','0912000001','Hệ thống sân bóng đá và cầu lông','APPROVED','Hồ sơ hợp lệ',now() - interval '39 days',now() - interval '38 days'),
  ('20000000-0000-4000-8000-000000000102','20000000-0000-4000-8000-000000000002','Hộ kinh doanh Sân Pickleball Hà Đông','Trần Thị Chờ Duyệt','12 Quang Trung, Hà Đông, Hà Nội','0912000002','Mới mở 2 sân pickleball','PENDING',NULL,now() - interval '1 day',NULL)
ON CONFLICT ("id") DO NOTHING;

-- 4) Môn thể thao (dùng lại nếu đã có – trùng tên với dữ liệu trên Neon)
INSERT INTO "SportType" ("id","name","status") VALUES
  (gen_random_uuid(),'Bóng đá 5','ACTIVE'),
  (gen_random_uuid(),'Bóng đá 7','ACTIVE'),
  (gen_random_uuid(),'Cầu lông','ACTIVE')
ON CONFLICT ("name") DO NOTHING;

-- 5) Cụm sân
INSERT INTO "CourtComplex"
  ("id","ownerId","name","description","address","province","district","ward","latitude","longitude","phone","status","createdAt","updatedAt") VALUES
  ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000001','Sân bóng Xuân Thủy','Sân cỏ nhân tạo có mái che, bãi gửi xe rộng','144 Xuân Thủy','Hà Nội','Cầu Giấy','Dịch Vọng Hậu',21.0368000,105.7826000,'0912000001','ACTIVE',now() - interval '38 days',now()),
  ('20000000-0000-4000-8000-000000000202','20000000-0000-4000-8000-000000000001','Cầu lông Thái Hà','Nhà thi đấu cầu lông thảm chuẩn, điều hòa','25 Thái Hà','Hà Nội','Đống Đa','Trung Liệt',21.0126000,105.8205000,'0912000011','ACTIVE',now() - interval '30 days',now())
ON CONFLICT ("id") DO NOTHING;

-- 6) Sân con
INSERT INTO "SportField" ("id","complexId","sportTypeId","name","code","description","capacity","isActive","createdAt","updatedAt")
SELECT x.id::uuid, x.complex_id::uuid, st.id, x.name, x.code, x.description, x.capacity, true, now() - interval '30 days', now()
FROM (VALUES
  ('20000000-0000-4000-8000-000000000301','20000000-0000-4000-8000-000000000201','Bóng đá 5','Sân 5 người A','XT-5A','Sân 5 người, cỏ mới thay',10),
  ('20000000-0000-4000-8000-000000000302','20000000-0000-4000-8000-000000000201','Bóng đá 5','Sân 5 người B','XT-5B','Sân 5 người',10),
  ('20000000-0000-4000-8000-000000000303','20000000-0000-4000-8000-000000000201','Bóng đá 7','Sân 7 người','XT-7','Sân 7 người, có đèn LED',14),
  ('20000000-0000-4000-8000-000000000304','20000000-0000-4000-8000-000000000202','Cầu lông','Sân cầu lông 1','TH-CL1','Thảm Yonex',4),
  ('20000000-0000-4000-8000-000000000305','20000000-0000-4000-8000-000000000202','Cầu lông','Sân cầu lông 2','TH-CL2','Thảm Yonex',4)
) AS x(id, complex_id, sport, name, code, description, capacity)
JOIN "SportType" st ON st.name = x.sport
ON CONFLICT ("id") DO NOTHING;

-- 7) Giờ mở/đóng cửa + độ dài khung giờ (0 = Chủ nhật ... 6 = Thứ bảy)
--    Sân bóng: 06:00–22:00, cuối tuần tới 23:00, khung 60 phút.
--    Cầu lông: 07:00–21:00, khung 30 phút, Chủ nhật nghỉ.
INSERT INTO "OperatingHour" ("id","fieldId","dayOfWeek","openTime","closeTime","slotDuration","isClosed")
SELECT
  ('20000000-0000-4000-8000-0000004' || right(f.id::text, 2) || lpad(d::text, 3, '0'))::uuid,
  f.id, d,
  CASE WHEN f.code LIKE 'TH-%' THEN time '07:00' ELSE time '06:00' END,
  CASE WHEN f.code LIKE 'TH-%' THEN time '21:00'
       WHEN d IN (0, 6) THEN time '23:00' ELSE time '22:00' END,
  CASE WHEN f.code LIKE 'TH-%' THEN 30 ELSE 60 END,
  (f.code LIKE 'TH-%' AND d = 0)
FROM "SportField" f
CROSS JOIN generate_series(0, 6) AS d
WHERE f."complexId" IN ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000202')
ON CONFLICT ("id") DO NOTHING;

-- 8) Bảng giá: giá cơ bản cả ngày, giờ vàng 17:00–21:00, cuối tuần (T7 = 6, CN = 0).
--    Ưu tiên (priority) cao hơn sẽ thắng khi các khung chồng nhau. 00:00 ở endTime = hết ngày.
INSERT INTO "PricingRule" ("id","fieldId","name","dayOfWeek","startTime","endTime","pricePerHour","priority","status")
SELECT
  ('20000000-0000-4000-8000-0000005' || right(f.id::text, 2) || r.seq)::uuid,
  f.id, r.name, r.dow, r.start_t, r.end_t,
  r.factor * CASE f.code WHEN 'XT-7' THEN 500000 WHEN 'XT-5A' THEN 300000 WHEN 'XT-5B' THEN 300000 ELSE 80000 END,
  r.priority, 'ACTIVE'
FROM "SportField" f
CROSS JOIN (VALUES
  ('001','Giá cơ bản',              NULL::int, time '00:00', time '00:00', 1.0, 0),
  ('002','Giờ vàng',                NULL,      time '17:00', time '21:00', 1.5, 10),
  ('003','Cuối tuần – Thứ bảy',     6,         time '00:00', time '00:00', 1.2, 5),
  ('004','Cuối tuần – Chủ nhật',    0,         time '00:00', time '00:00', 1.2, 5),
  ('005','Giờ vàng cuối tuần – T7', 6,         time '17:00', time '21:00', 1.7, 20),
  ('006','Giờ vàng cuối tuần – CN', 0,         time '17:00', time '21:00', 1.7, 20)
) AS r(seq, name, dow, start_t, end_t, factor, priority)
WHERE f."complexId" IN ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000202')
ON CONFLICT ("id") DO NOTHING;

-- 9) Lịch bảo trì: Sân 7 người, 3 ngày tới 06:00–10:00
INSERT INTO "CourtBlock" ("id","fieldId","createdBy","startAt","endAt","reason","status")
SELECT '20000000-0000-4000-8000-000000000601',
       '20000000-0000-4000-8000-000000000303',
       '20000000-0000-4000-8000-000000000001',
       ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 3 + time '06:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 3 + time '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       'Thay lưới khung thành',
       'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM "CourtBlock" WHERE "id" = '20000000-0000-4000-8000-000000000601');

-- 10) Đơn đặt sân – ngày tính theo hôm nay (giờ VN), giá tính đúng theo bảng giá ở trên.
--     Mã đơn có ngày để chạy lại hôm khác vẫn sinh đơn mới cho đúng hôm đó.
CREATE TEMP TABLE muc2_booking_input ON COMMIT DROP AS
SELECT
  'M2-' || to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYMMDD') || '-' || x.code AS booking_code,
  x.field_id::uuid AS field_id,
  x.user_id::uuid AS user_id,
  x.status::"BookingStatus" AS status,
  x.reason,
  ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + x.day_offset) AS play_date,
  x.start_hour,
  x.hours
FROM (VALUES
  -- Đã xác nhận trong 30 ngày qua → doanh thu ngày/tháng
  ('C01','20000000-0000-4000-8000-000000000301','20000000-0000-4000-8000-000000000003','CONFIRMED',NULL,-28,18,1),
  ('C02','20000000-0000-4000-8000-000000000303','20000000-0000-4000-8000-000000000004','CONFIRMED',NULL,-24,19,2),
  ('C03','20000000-0000-4000-8000-000000000302','20000000-0000-4000-8000-000000000003','CONFIRMED',NULL,-20, 8,1),
  ('C04','20000000-0000-4000-8000-000000000304','20000000-0000-4000-8000-000000000004','CONFIRMED',NULL,-16,10,2),
  ('C05','20000000-0000-4000-8000-000000000301','20000000-0000-4000-8000-000000000004','CONFIRMED',NULL,-12,17,1),
  ('C06','20000000-0000-4000-8000-000000000305','20000000-0000-4000-8000-000000000003','CONFIRMED',NULL, -9,18,1),
  ('C07','20000000-0000-4000-8000-000000000303','20000000-0000-4000-8000-000000000003','CONFIRMED',NULL, -6,20,1),
  ('C08','20000000-0000-4000-8000-000000000302','20000000-0000-4000-8000-000000000004','CONFIRMED',NULL, -4,15,2),
  ('C09','20000000-0000-4000-8000-000000000304','20000000-0000-4000-8000-000000000003','CONFIRMED',NULL, -2, 9,1),
  ('C10','20000000-0000-4000-8000-000000000301','20000000-0000-4000-8000-000000000003','CONFIRMED',NULL, -1,19,1),
  -- Sắp tới, đã xác nhận → hiện trên lịch sân
  ('C11','20000000-0000-4000-8000-000000000302','20000000-0000-4000-8000-000000000004','CONFIRMED',NULL,  2,18,1),
  -- Sắp tới, chờ duyệt → test Xác nhận / Từ chối
  ('P01','20000000-0000-4000-8000-000000000301','20000000-0000-4000-8000-000000000003','PENDING',  NULL,  1,18,1),
  ('P02','20000000-0000-4000-8000-000000000303','20000000-0000-4000-8000-000000000004','PENDING',  NULL,  1,19,2),
  ('P03','20000000-0000-4000-8000-000000000304','20000000-0000-4000-8000-000000000003','PENDING',  NULL,  2, 8,1),
  ('P04','20000000-0000-4000-8000-000000000302','20000000-0000-4000-8000-000000000004','PENDING',  NULL,  4,20,1),
  -- Đơn bị từ chối / bị hủy → các tab còn lại
  ('R01','20000000-0000-4000-8000-000000000303','20000000-0000-4000-8000-000000000003','REJECTED','Sân đang bảo trì khung giờ này', 3, 7,1),
  ('X01','20000000-0000-4000-8000-000000000305','20000000-0000-4000-8000-000000000004','CANCELLED','Khách bận việc đột xuất', 1,15,1)
) AS x(code, field_id, user_id, status, reason, day_offset, start_hour, hours);

CREATE TEMP TABLE muc2_booking_slot ON COMMIT DROP AS
SELECT
  b.booking_code,
  (b.play_date + make_interval(hours => h)) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS start_at,
  (b.play_date + make_interval(hours => h + 1)) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS end_at,
  (
    SELECT pr."pricePerHour"
    FROM "PricingRule" pr
    WHERE pr."fieldId" = b.field_id
      AND pr."status" = 'ACTIVE'
      AND (pr."dayOfWeek" IS NULL OR pr."dayOfWeek" = extract(dow FROM b.play_date)::int)
      AND pr."startTime" <= make_time(h, 0, 0)
      AND (pr."endTime" = time '00:00' OR pr."endTime" >= make_time(h + 1, 0, 0) OR h + 1 = 24)
    ORDER BY pr."priority" DESC, (pr."dayOfWeek" IS NOT NULL) DESC
    LIMIT 1
  ) AS unit_price
FROM muc2_booking_input b
CROSS JOIN LATERAL generate_series(b.start_hour, b.start_hour + b.hours - 1) AS h;

INSERT INTO "Booking"
  ("id","bookingCode","startAt","endAt","totalDuration","totalPrice","status",
   "customerName","customerPhone","customerEmail","cancellationReason",
   "confirmedBy","confirmedAt","cancelledBy","cancelledAt","userId","fieldId","createdAt","updatedAt")
SELECT
  gen_random_uuid(),
  b.booking_code,
  (b.play_date + make_interval(hours => b.start_hour)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
  (b.play_date + make_interval(hours => b.start_hour + b.hours)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
  b.hours * 60,
  (SELECT sum(s.unit_price) FROM muc2_booking_slot s WHERE s.booking_code = b.booking_code),
  b.status,
  u.name, u.phone, u.email,
  b.reason,
  CASE WHEN b.status IN ('CONFIRMED','REJECTED') THEN '20000000-0000-4000-8000-000000000001'::uuid END,
  CASE WHEN b.status = 'CONFIRMED' THEN now() - interval '1 hour' END,
  CASE WHEN b.status = 'REJECTED' THEN '20000000-0000-4000-8000-000000000001'::uuid
       WHEN b.status = 'CANCELLED' THEN b.user_id END,
  CASE WHEN b.status IN ('REJECTED','CANCELLED') THEN now() - interval '1 hour' END,
  b.user_id, b.field_id,
  now() - interval '2 hours', now()
FROM muc2_booking_input b
JOIN "User" u ON u.id = b.user_id
ON CONFLICT ("bookingCode") DO NOTHING;

INSERT INTO "BookingSlot" ("id","bookingId","startAt","endAt","unitPrice","subtotal")
SELECT gen_random_uuid(), bk.id, s.start_at, s.end_at, s.unit_price, s.unit_price
FROM muc2_booking_slot s
JOIN "Booking" bk ON bk."bookingCode" = s.booking_code
WHERE NOT EXISTS (SELECT 1 FROM "BookingSlot" x WHERE x."bookingId" = bk.id);

INSERT INTO "BookingStatusHistory" ("id","bookingId","changedBy","oldStatus","newStatus","reason","changedAt")
SELECT gen_random_uuid(), bk.id, bk."userId", NULL, 'PENDING', NULL, bk."createdAt"
FROM "Booking" bk
WHERE bk."bookingCode" IN (SELECT booking_code FROM muc2_booking_input)
  AND NOT EXISTS (SELECT 1 FROM "BookingStatusHistory" h WHERE h."bookingId" = bk.id);

INSERT INTO "BookingStatusHistory" ("id","bookingId","changedBy","oldStatus","newStatus","reason","changedAt")
SELECT gen_random_uuid(), bk.id, COALESCE(bk."confirmedBy", bk."cancelledBy"), 'PENDING', bk."status", bk."cancellationReason", now() - interval '1 hour'
FROM "Booking" bk
WHERE bk."bookingCode" IN (SELECT booking_code FROM muc2_booking_input)
  AND bk."status" <> 'PENDING'
  AND (SELECT count(*) FROM "BookingStatusHistory" h WHERE h."bookingId" = bk.id) = 1;

COMMIT;

-- Kiểm tra nhanh sau khi chạy
SELECT c."name" AS cum_san, count(DISTINCT f.id) AS so_san,
       count(b.id) FILTER (WHERE b."status" = 'PENDING')   AS cho_duyet,
       count(b.id) FILTER (WHERE b."status" = 'CONFIRMED') AS da_xac_nhan,
       coalesce(sum(b."totalPrice") FILTER (WHERE b."status" = 'CONFIRMED'), 0) AS doanh_thu
FROM "CourtComplex" c
JOIN "SportField" f ON f."complexId" = c.id
LEFT JOIN "Booking" b ON b."fieldId" = f.id
WHERE c."ownerId" = '20000000-0000-4000-8000-000000000001'
GROUP BY c."name"
ORDER BY c."name";

-- =====================================================================
-- DỌN DẸP (chỉ chạy khi muốn xóa hết dữ liệu mẫu mục 2) – bỏ dấu -- ở đầu các dòng dưới
-- =====================================================================
-- BEGIN;
-- DELETE FROM "BookingStatusHistory" WHERE "bookingId" IN (SELECT id FROM "Booking" WHERE "bookingCode" LIKE 'M2-%');
-- DELETE FROM "BookingSlot"          WHERE "bookingId" IN (SELECT id FROM "Booking" WHERE "bookingCode" LIKE 'M2-%');
-- DELETE FROM "Booking"              WHERE "bookingCode" LIKE 'M2-%';
-- DELETE FROM "CourtBlock"           WHERE "fieldId" IN (SELECT id FROM "SportField" WHERE "complexId" IN ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000202'));
-- DELETE FROM "PricingRule"          WHERE "fieldId" IN (SELECT id FROM "SportField" WHERE "complexId" IN ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000202'));
-- DELETE FROM "OperatingHour"        WHERE "fieldId" IN (SELECT id FROM "SportField" WHERE "complexId" IN ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000202'));
-- DELETE FROM "SportField"           WHERE "complexId" IN ('20000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000202');
-- DELETE FROM "CourtComplex"         WHERE "ownerId" = '20000000-0000-4000-8000-000000000001';
-- DELETE FROM "OwnerApplication"     WHERE "userId" IN ('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002');
-- DELETE FROM "UserRole"             WHERE "userId"::text LIKE '20000000-0000-4000-8000-00000000000%';
-- DELETE FROM "User"                 WHERE "id"::text LIKE '20000000-0000-4000-8000-00000000000%';
-- COMMIT;
