-- =========================================================
-- SEED DATA - Sports Court Booking
-- PostgreSQL / Neon
-- Chay sau khi da tao day du cac bang, enum va FK.
-- Du lieu mau de test local/development, khong dung production.
-- =========================================================

BEGIN;

-- 1) USERS
INSERT INTO "User"
("id","email","name","phone","passwordHash","avatar_url","status","createdAt","updatedAt")
VALUES
('10000000-0000-4000-8000-000000000001','admin@sportbooking.test','System Admin','0900000001','REPLACE_WITH_BCRYPT_HASH','https://example.com/avatar/admin.png','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000002','owner1@sportbooking.test','Nguyen Van An','0900000002','REPLACE_WITH_BCRYPT_HASH','https://example.com/avatar/owner1.png','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000003','owner2@sportbooking.test','Tran Thi Binh','0900000003','REPLACE_WITH_BCRYPT_HASH','https://example.com/avatar/owner2.png','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000004','customer1@sportbooking.test','Le Minh Quan','0900000004','REPLACE_WITH_BCRYPT_HASH','https://example.com/avatar/customer1.png','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000005','customer2@sportbooking.test','Pham Thu Ha','0900000005','REPLACE_WITH_BCRYPT_HASH','https://example.com/avatar/customer2.png','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000006','customer3@sportbooking.test','Do Hoang Nam','0900000006','REPLACE_WITH_BCRYPT_HASH','https://example.com/avatar/customer3.png','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- 2) ROLES + USER ROLES
INSERT INTO "Role" ("id","name","description") VALUES
('20000000-0000-4000-8000-000000000001','ADMIN','Quan tri he thong'),
('20000000-0000-4000-8000-000000000002','OWNER','Chu cum san'),
('20000000-0000-4000-8000-000000000003','CUSTOMER','Khach dat san')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "UserRole" ("id","userId","roleId") VALUES
('21000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
('21000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002'),
('21000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002'),
('21000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000003'),
('21000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000003'),
('21000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000003')
ON CONFLICT ("id") DO NOTHING;

-- 3) OWNER APPLICATIONS
INSERT INTO "OwnerApplication"
("id","userId","businessName","representativeName","businessAddress","businessPhone","description","status","reviewedBy","reviewReason","submittedAt","reviewedAt")
VALUES
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','An Sport Center','Nguyen Van An','Cau Giay, Ha Noi, Viet Nam','02430000001','Cum san bong da va cau long','APPROVED','10000000-0000-4000-8000-000000000001','Ho so hop le',CURRENT_TIMESTAMP - INTERVAL '30 days',CURRENT_TIMESTAMP - INTERVAL '29 days'),
('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','Binh Minh Pickleball','Tran Thi Binh','Nam Tu Liem, Ha Noi, Viet Nam','02430000002','Cum san pickleball','PENDING',NULL,NULL,CURRENT_TIMESTAMP - INTERVAL '1 day',NULL)
ON CONFLICT ("id") DO NOTHING;

-- 4) SPORT TYPES
INSERT INTO "SportType" ("id","name","description","iconUrl","status") VALUES
('40000000-0000-4000-8000-000000000001','Bong da mini','San bong da 5-7 nguoi','https://example.com/icons/football.png','ACTIVE'),
('40000000-0000-4000-8000-000000000002','Cau long','San cau long trong nha','https://example.com/icons/badminton.png','ACTIVE'),
('40000000-0000-4000-8000-000000000003','Pickleball','San pickleball','https://example.com/icons/pickleball.png','ACTIVE')
ON CONFLICT ("id") DO NOTHING;

-- 5) COURT COMPLEXES
INSERT INTO "CourtComplex"
("id","ownerId","name","description","address","province","district","ward","latitude","longitude","phone","status","createdAt","updatedAt")
VALUES
('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','An Sport Center','Cum san the thao da mon','Duong Tran Thai Tong, Cau Giay, Ha Noi, Viet Nam','Ha Noi','Cau Giay','Dich Vong Hau',21.0368000,105.7823000,'02430000001','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','Binh Minh Pickleball','Cum san pickleball hien dai','Duong Le Duc Tho, Nam Tu Liem, Ha Noi, Viet Nam','Ha Noi','Nam Tu Liem','My Dinh 2',21.0285000,105.7654000,'02430000002','PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Correct the second longitude below if your SQL editor rejects a placeholder:
UPDATE "CourtComplex"
SET "longitude" = 105.7654000
WHERE "id" = '50000000-0000-4000-8000-000000000002';

-- 6) SPORT FIELDS
INSERT INTO "SportField"
("id","complexId","sportTypeId","name","code","description","capacity","isActive","createdAt","updatedAt")
VALUES
('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','San bong da 1','BD01','San co nhan tao 5 nguoi',10,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','San bong da 2','BD02','San co nhan tao 7 nguoi',14,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('60000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','San cau long 1','CL01','San cau long trong nha',4,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('60000000-0000-4000-8000-000000000004','50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003','San pickleball 1','PB01','San pickleball tieu chuan',4,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- 7) OPERATING HOURS: dayOfWeek dung quy uoc 0=CN ... 6=Thu bay
INSERT INTO "OperatingHour" ("id","fieldId","dayOfWeek","openTime","closeTime","slotDuration","isClosed")
SELECT ('70000000-0000-4000-8000-' || lpad((row_number() OVER (ORDER BY f."id", d.day_no))::text,12,'0'))::uuid,
       f."id", d.day_no, TIME '06:00', TIME '23:00', 60, false
FROM "SportField" f
CROSS JOIN generate_series(0,6) AS d(day_no)
WHERE f."id" IN (
'60000000-0000-4000-8000-000000000001',
'60000000-0000-4000-8000-000000000002',
'60000000-0000-4000-8000-000000000003',
'60000000-0000-4000-8000-000000000004')
ON CONFLICT ("id") DO NOTHING;

-- 8) PRICING RULES
INSERT INTO "PricingRule"
("id","fieldId","name","dayOfWeek","startTime","endTime","pricePerHour","effectiveFrom","effectiveTo","priority","status")
VALUES
('80000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Gia ngay thuong',NULL,'06:00','17:00',300000,NULL,NULL,1,'ACTIVE'),
('80000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001','Gia gio cao diem',NULL,'17:00','23:00',450000,NULL,NULL,2,'ACTIVE'),
('80000000-0000-4000-8000-000000000003','60000000-0000-4000-8000-000000000002','Gia san bong 2',NULL,'06:00','23:00',500000,NULL,NULL,1,'ACTIVE'),
('80000000-0000-4000-8000-000000000004','60000000-0000-4000-8000-000000000003','Gia cau long',NULL,'06:00','23:00',100000,NULL,NULL,1,'ACTIVE'),
('80000000-0000-4000-8000-000000000005','60000000-0000-4000-8000-000000000004','Gia pickleball',NULL,'06:00','23:00',180000,NULL,NULL,1,'ACTIVE')
ON CONFLICT ("id") DO NOTHING;

-- 9) COURT BLOCK: khoa bao tri mot khung gio trong tuong lai
INSERT INTO "CourtBlock"
("id","fieldId","createdBy","startAt","endAt","reason","status")
VALUES
('90000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '3 days') + INTERVAL '08 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '3 days') + INTERVAL '10 hours',
 'Bao tri mat san','ACTIVE')
ON CONFLICT ("id") DO NOTHING;

-- 10) BOOKINGS: cac booking mau khong bi trung gio tren cung san
INSERT INTO "Booking"
("id","bookingCode","startAt","endAt","totalDuration","totalPrice","status","customerNote","cancellationReason","confirmedBy","confirmedAt","cancelledBy","cancelledAt","completedAt","userId","fieldId","createdAt","updatedAt")
VALUES
('a0000000-0000-4000-8000-000000000001','BK-DEMO-0001',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '08 hours',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '10 hours',
 120,600000,'COMPLETED','Dat san giao huu',NULL,'10000000-0000-4000-8000-000000000002',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '3 days') + INTERVAL '12 hours',NULL,NULL,
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '10 hours',
 '10000000-0000-4000-8000-000000000004','60000000-0000-4000-8000-000000000001',CURRENT_TIMESTAMP - INTERVAL '3 days',CURRENT_TIMESTAMP),
('a0000000-0000-4000-8000-000000000002','BK-DEMO-0002',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '1 day') + INTERVAL '17 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '1 day') + INTERVAL '19 hours',
 120,900000,'CONFIRMED','Dat san da thanh toan tai quay',NULL,'10000000-0000-4000-8000-000000000002',
 CURRENT_TIMESTAMP,NULL,NULL,NULL,
 '10000000-0000-4000-8000-000000000005','60000000-0000-4000-8000-000000000001',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('a0000000-0000-4000-8000-000000000003','BK-DEMO-0003',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '2 days') + INTERVAL '09 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '2 days') + INTERVAL '10 hours',
 60,100000,'PENDING','Muon san gan cua vao',NULL,NULL,NULL,NULL,NULL,NULL,
 '10000000-0000-4000-8000-000000000006','60000000-0000-4000-8000-000000000003',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('a0000000-0000-4000-8000-000000000004','BK-DEMO-0004',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '1 day') + INTERVAL '15 hours',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '1 day') + INTERVAL '16 hours',
 60,180000,'CANCELLED','Khach doi lich','Khach hang yeu cau huy',NULL,NULL,
 '10000000-0000-4000-8000-000000000003',CURRENT_TIMESTAMP - INTERVAL '2 days',NULL,
 '10000000-0000-4000-8000-000000000004','60000000-0000-4000-8000-000000000004',CURRENT_TIMESTAMP - INTERVAL '2 days',CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- 11) BOOKING SLOTS
INSERT INTO "BookingSlot" ("id","bookingId","startAt","endAt","unitPrice","subtotal") VALUES
('a1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '08 hours',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '09 hours',300000,300000),
('a1000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '09 hours',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '2 days') + INTERVAL '10 hours',300000,300000),
('a1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000002',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '1 day') + INTERVAL '17 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '1 day') + INTERVAL '18 hours',450000,450000),
('a1000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000002',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '1 day') + INTERVAL '18 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '1 day') + INTERVAL '19 hours',450000,450000),
('a1000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '2 days') + INTERVAL '09 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '2 days') + INTERVAL '10 hours',100000,100000),
('a1000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000004',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '1 day') + INTERVAL '15 hours',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '1 day') + INTERVAL '16 hours',180000,180000)
ON CONFLICT ("id") DO NOTHING;

-- 12) BOOKING HOLD: hold con han trong tuong lai, chua trung booking
INSERT INTO "BookingHold"
("id","userId","fieldId","startAt","endAt","expiresAt","status","bookingId","createdAt")
VALUES
('b0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004',
 '60000000-0000-4000-8000-000000000002',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '4 days') + INTERVAL '13 hours',
 date_trunc('day', CURRENT_TIMESTAMP + INTERVAL '4 days') + INTERVAL '14 hours',
 CURRENT_TIMESTAMP + INTERVAL '5 minutes','ACTIVE',NULL,CURRENT_TIMESTAMP),
('b0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005',
 '60000000-0000-4000-8000-000000000003',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '1 day') + INTERVAL '11 hours',
 date_trunc('day', CURRENT_TIMESTAMP - INTERVAL '1 day') + INTERVAL '12 hours',
 CURRENT_TIMESTAMP - INTERVAL '1 day','EXPIRED',NULL,CURRENT_TIMESTAMP - INTERVAL '2 days')
ON CONFLICT ("id") DO NOTHING;

-- 13) BOOKING STATUS HISTORY
INSERT INTO "BookingStatusHistory"
("id","bookingId","changedBy","oldStatus","newStatus","reason","changedAt")
VALUES
('c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004',NULL,'PENDING','Khach tao booking',CURRENT_TIMESTAMP - INTERVAL '3 days'),
('c0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','PENDING','CONFIRMED','Chu san xac nhan',CURRENT_TIMESTAMP - INTERVAL '3 days' + INTERVAL '10 minutes'),
('c0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','CONFIRMED','COMPLETED','Booking da hoan thanh',CURRENT_TIMESTAMP - INTERVAL '2 days' + INTERVAL '10 hours'),
('c0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005',NULL,'PENDING','Khach tao booking',CURRENT_TIMESTAMP),
('c0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','PENDING','CONFIRMED','Chu san xac nhan',CURRENT_TIMESTAMP + INTERVAL '1 minute')
ON CONFLICT ("id") DO NOTHING;

-- 14) REVIEW: booking da COMPLETED
INSERT INTO "Review"
("id","bookingId","userId","complexId","rating","comment","status","createdAt","updatedAt")
VALUES
('d0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000004','50000000-0000-4000-8000-000000000001',
 5,'San sach se, nhan vien ho tro tot.','VISIBLE',CURRENT_TIMESTAMP - INTERVAL '1 day',CURRENT_TIMESTAMP - INTERVAL '1 day')
ON CONFLICT ("id") DO NOTHING;

-- 15) COMPLAINT
INSERT INTO "Complaint"
("id","bookingId","userId","assignedAdminId","title","description","evidenceUrl","status","resolution","createdAt","resolvedAt")
VALUES
('e0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004',
 '10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001',
 'Yeu cau ho tro huy lich','Khach hang can xac nhan lai chinh sach huy lich',NULL,'OPEN',NULL,CURRENT_TIMESTAMP - INTERVAL '1 day',NULL)
ON CONFLICT ("id") DO NOTHING;

-- 16) NOTIFICATIONS
INSERT INTO "Notification"
("id","userId","title","content","type","referenceId","referenceType","isRead","createdAt")
VALUES
('f0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','Dat san thanh cong','Booking BK-DEMO-0002 da duoc tao.','BOOKING','a0000000-0000-4000-8000-000000000002','Booking',false,CURRENT_TIMESTAMP),
('f0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Co don dat san moi','Ban co mot booking dang cho xu ly.','BOOKING','a0000000-0000-4000-8000-000000000003','Booking',false,CURRENT_TIMESTAMP),
('f0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Ho so chu san moi','Co ho so chu san dang cho duyet.','OWNER_APPLICATION','30000000-0000-4000-8000-000000000002','OwnerApplication',true,CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

COMMIT;

-- Kiem tra nhanh so luong du lieu
SELECT 'User' AS table_name, COUNT(*) AS total FROM "User"
UNION ALL SELECT 'Role', COUNT(*) FROM "Role"
UNION ALL SELECT 'SportField', COUNT(*) FROM "SportField"
UNION ALL SELECT 'Booking', COUNT(*) FROM "Booking"
UNION ALL SELECT 'BookingSlot', COUNT(*) FROM "BookingSlot"
UNION ALL SELECT 'Review', COUNT(*) FROM "Review";



-- =============================================
-- SEED DATA: COMPLAINT
-- Hệ thống đặt lịch sân thể thao
-- Yêu cầu: Đã có dữ liệu Booking, User, Role
-- =============================================

BEGIN;

WITH ranked_bookings AS (
    SELECT
        b."id",
        b."userId",
        ROW_NUMBER() OVER (
            ORDER BY b."createdAt", b."id"
        ) AS rn
    FROM "Booking" b
),

admin_user AS (
    SELECT u."id"
    FROM "User" u
    JOIN "UserRole" ur ON ur."userId" = u."id"
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE UPPER(r."name") = 'ADMIN'
    LIMIT 1
),

complaint_cases AS (
    SELECT *
    FROM (VALUES
        (
            1,
            'Chủ sân không cung cấp sân đúng giờ',
            'Khách hàng phản ánh đã đặt sân thành công nhưng khi đến nơi, sân chưa được chuẩn bị và không thể sử dụng đúng thời gian đã đặt.',
            'https://example.com/evidence/complaint-01.jpg',
            'RESOLVED',
            'Đã xác minh thông tin Booking và ghi nhận phản ánh có căn cứ. Admin đã yêu cầu Chủ sân giải trình và nhắc nhở về trách nhiệm cung cấp sân đúng thời gian.',
            7,
            2
        ),
        (
            2,
            'Sân thực tế không giống mô tả',
            'Khách hàng phản ánh chất lượng sân thực tế không giống hình ảnh và thông tin được đăng tải trên hệ thống.',
            'https://example.com/evidence/complaint-02.jpg',
            'IN_PROGRESS',
            NULL,
            5,
            NULL
        ),
        (
            3,
            'Phản ánh bị tính sai giá thuê sân',
            'Khách hàng cho rằng tổng tiền thanh toán cao hơn mức giá hiển thị khi đặt sân. Đề nghị Admin kiểm tra quy tắc giá và chi tiết BookingSlot.',
            NULL,
            'WAITING_RESPONSE',
            NULL,
            3,
            NULL
        ),
        (
            4,
            'Chủ sân tự ý hủy lịch đặt',
            'Khách hàng phản ánh Chủ sân đã hủy lịch đặt sau khi Booking được xác nhận mà không có thông báo hoặc lý do thỏa đáng.',
            'https://example.com/evidence/complaint-04.jpg',
            'RESOLVED',
            'Sau khi kiểm tra lịch sử trạng thái Booking và làm việc với Chủ sân, Admin xác nhận việc hủy lịch không đúng quy định. Đã ghi nhận vi phạm và gửi cảnh báo đến Chủ sân.',
            10,
            1
        ),
        (
            5,
            'Khiếu nại về chất lượng sân không có đủ căn cứ',
            'Khách hàng phản ánh mặt sân không đạt chất lượng mong muốn nhưng chưa cung cấp hình ảnh hoặc bằng chứng cụ thể.',
            NULL,
            'OPEN',
            NULL,
            1,
            NULL
        )
    ) AS c(
        case_no,
        title,
        description,
        evidence_url,
        status,
        resolution,
        hours_ago,
        resolved_hours_ago
    )
)

INSERT INTO "Complaint" (
    "id",
    "bookingId",
    "userId",
    "assignedAdminId",
    "title",
    "description",
    "evidenceUrl",
    "status",
    "resolution",
    "createdAt",
    "resolvedAt"
)
SELECT
    gen_random_uuid(),
    b."id",
    b."userId",
    (SELECT "id" FROM admin_user),
    c.title,
    c.description,
    c.evidence_url,
    c.status,
    c.resolution,
    CURRENT_TIMESTAMP - (c.hours_ago * INTERVAL '1 hour'),
    CASE
        WHEN c.resolved_hours_ago IS NOT NULL
        THEN CURRENT_TIMESTAMP
             - (c.resolved_hours_ago * INTERVAL '1 hour')
        ELSE NULL
    END
FROM complaint_cases c
JOIN ranked_bookings b
    ON b.rn = c.case_no
ORDER BY c.case_no;

COMMIT;
