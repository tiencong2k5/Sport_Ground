-- Du lieu kiem thu Muc 2: Chu san va quan ly san.
-- Target da doi chieu: sports-court-booking / production / neondb.
-- Mat khau tat ca tai khoan MOI ben duoi: PassDemo123 (bcrypt cost 12).
-- Khong xoa, cap nhat mat khau hay ghi de tai khoan/du lieu co san.
-- ID co dinh; chay lai khong nhan doi va khong reset ket qua test.
-- Ngay cho cac don mau duoc tinh theo gio Viet Nam khi chay lan dau.
BEGIN;
SET LOCAL TIME ZONE 'UTC';

DO $seed$
DECLARE
  prefix CONSTANT text := 'sportground:muc2-team-demo:v1:';
  demo_hash CONSTANT text := '$2b$12$HO2saBUaBtwm8OjHUU5sVeJMGhzdVpyNk5xOkvGa2bE2VQOXw625W';
  today_vn date := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  owner_id uuid := md5(prefix || 'user:owner-approved')::uuid;
  r record;
  p record;
  user_id uuid;
  field_id uuid;
  booking_id uuid;
  play_date date;
  start_at timestamptz;
  end_at timestamptz;
  price numeric;
  total_price numeric;
  duration_minutes integer;
  inserted integer;
  i integer;
  j integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(prefix));
  IF to_regclass('public."CourtComplex"') IS NULL OR to_regclass('public."OwnerApplication"') IS NULL THEN
    RAISE EXCEPTION 'Can schema Admin voi CourtComplex va OwnerApplication; dung chay tren schema cu.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public."Role" WHERE name='OWNER')
    OR NOT EXISTS (SELECT 1 FROM public."Role" WHERE name='CUSTOMER') THEN
    RAISE EXCEPTION 'Can cac role OWNER va CUSTOMER da duoc nhom tao.';
  END IF;

  FOR r IN SELECT * FROM (VALUES
    ('owner-approved', 'nguyenvanan01@gmail.com', 'Nguyễn Văn An', '0912345601', 'OWNER', 'APPROVED'),
    ('owner-pending', 'tranthibinh02@gmail.com', 'Trần Thị Bình', '0912345602', 'OWNER', 'PENDING'),
    ('owner-rejected', 'lehoangphuc03@gmail.com', 'Lê Hoàng Phúc', '0912345603', 'OWNER', 'REJECTED'),
    ('customer-anh', 'nguyenminhanh01@gmail.com', 'Nguyễn Minh Anh', '0901234501', 'CUSTOMER', NULL),
    ('customer-nam', 'tranhoangnam02@gmail.com', 'Trần Hoàng Nam', '0901234502', 'CUSTOMER', NULL),
    ('customer-bao', 'lequocbao03@gmail.com', 'Lê Quốc Bảo', '0901234503', 'CUSTOMER', NULL)
  ) AS accounts(slug,email,full_name,phone,role_name,owner_status)
  LOOP
    user_id := md5(prefix || 'user:' || r.slug)::uuid;
    IF EXISTS (SELECT 1 FROM public."User" u WHERE u.email=r.email AND u.id<>user_id)
      OR EXISTS (SELECT 1 FROM public."User" u WHERE u.id=user_id AND u.email<>r.email) THEN
      RAISE EXCEPTION 'Email/ID % da ton tai ngoai bo demo. Khong thay doi tai khoan do.', r.email;
    END IF;
    INSERT INTO public."User" (id,email,name,phone,"passwordHash",status,"createdAt","updatedAt")
    VALUES (user_id,r.email,r.full_name,r.phone,demo_hash,'ACTIVE',CURRENT_TIMESTAMP-INTERVAL '90 days',CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public."UserRole" (id,"userId","roleId")
    SELECT md5(prefix || 'membership:' || r.slug)::uuid,user_id,role.id
    FROM public."Role" role WHERE role.name=r.role_name
    ON CONFLICT DO NOTHING;

    IF r.owner_status IS NOT NULL THEN
      INSERT INTO public."OwnerApplication" (id,"userId","businessName","representativeName","businessAddress","businessPhone",description,status,"reviewReason","submittedAt","reviewedAt")
      VALUES (md5(prefix || 'application:' || r.slug)::uuid,user_id,
        CASE r.slug WHEN 'owner-approved' THEN 'Sân bóng An Phát' WHEN 'owner-pending' THEN 'Cụm sân Bình Minh' ELSE 'Sân bóng Hoàng Phúc' END,
        r.full_name,'123 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',r.phone,'Hồ sơ mẫu kiểm thử chức năng chủ sân.',r.owner_status,
        CASE WHEN r.owner_status='REJECTED' THEN 'Vui lòng bổ sung địa chỉ kinh doanh đầy đủ.' ELSE NULL END,
        CURRENT_TIMESTAMP-INTERVAL '30 days',CASE WHEN r.owner_status<>'PENDING' THEN CURRENT_TIMESTAMP-INTERVAL '29 days' ELSE NULL END)
      ON CONFLICT (id) DO NOTHING;
    END IF;
  END LOOP;

  INSERT INTO public."SportType" (id,name,status)
  VALUES (md5(prefix || 'sport:5')::uuid,'Bóng đá 5','ACTIVE'),(md5(prefix || 'sport:7')::uuid,'Bóng đá 7','ACTIVE')
  ON CONFLICT (name) DO NOTHING;

  FOR r IN SELECT * FROM (VALUES
    ('haichau','Cụm sân Hải Châu','123 Nguyễn Văn Linh','Hải Châu','0912345601'),
    ('thanhkhe','Cụm sân Thanh Khê','45 Điện Biên Phủ','Thanh Khê','0912345601')
  ) AS venues(slug,venue_name,address,district,phone)
  LOOP
    INSERT INTO public."CourtComplex" (id,"ownerId",name,description,address,province,district,phone,status,"createdAt","updatedAt")
    VALUES (md5(prefix || 'venue:' || r.slug)::uuid,owner_id,r.venue_name,'Sân cỏ nhân tạo, đèn chiếu sáng và bãi đỗ xe.',
      r.address,'Đà Nẵng',r.district,r.phone,'ACTIVE',CURRENT_TIMESTAMP-INTERVAL '90 days',CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO NOTHING;
  END LOOP;

  FOR r IN SELECT * FROM (VALUES
    ('hc1','haichau','Sân 1 - Bóng đá 5','Bóng đá 5',300000,450000,400000,500000,true),
    ('hc2','haichau','Sân 2 - Bóng đá 7','Bóng đá 7',500000,700000,650000,800000,true),
    ('tk1','thanhkhe','Sân 1 - Bóng đá 5','Bóng đá 5',350000,500000,450000,550000,true),
    ('tk2','thanhkhe','Sân 2 - Bóng đá 5','Bóng đá 5',400000,550000,500000,600000,false)
  ) AS fields(slug,venue_slug,field_name,sport_name,base_price,gold_price,weekend_price,weekend_gold_price,active)
  LOOP
    field_id := md5(prefix || 'field:' || r.slug)::uuid;
    INSERT INTO public."SportField" (id,"complexId","sportTypeId",name,code,description,"isActive","createdAt","updatedAt")
    SELECT field_id,md5(prefix || 'venue:' || r.venue_slug)::uuid,s.id,r.field_name,'MUC2-' || upper(r.slug),
      'Mặt cỏ nhân tạo, có hệ thống đèn chiếu sáng.',r.active,CURRENT_TIMESTAMP-INTERVAL '90 days',CURRENT_TIMESTAMP
    FROM public."SportType" s WHERE s.name=r.sport_name
    ON CONFLICT (id) DO NOTHING;

    FOR i IN 0..6 LOOP
      INSERT INTO public."OperatingHour" (id,"fieldId","dayOfWeek","openTime","closeTime","slotDuration","isClosed")
      VALUES (md5(prefix || 'hours:' || r.slug || ':' || i)::uuid,field_id,i,TIME '06:00',TIME '23:00',60,false)
      ON CONFLICT (id) DO NOTHING;
    END LOOP;

    FOR p IN SELECT * FROM (VALUES
      ('base','Base rate',NULL::integer,TIME '00:00',TIME '00:00',r.base_price,0),
      ('gold','Giờ vàng',NULL::integer,TIME '17:00',TIME '21:00',r.gold_price,1),
      ('sat','Cuối tuần - Thứ 7',6,TIME '00:00',TIME '00:00',r.weekend_price,2),
      ('sun','Cuối tuần - Chủ nhật',0,TIME '00:00',TIME '00:00',r.weekend_price,2),
      ('sat-gold','Giờ vàng cuối tuần - Thứ 7',6,TIME '17:00',TIME '21:00',r.weekend_gold_price,3),
      ('sun-gold','Giờ vàng cuối tuần - Chủ nhật',0,TIME '17:00',TIME '21:00',r.weekend_gold_price,3)
    ) AS rules(slug,rule_name,day_no,start_time,end_time,hourly_price,priority)
    LOOP
      INSERT INTO public."PricingRule" (id,"fieldId",name,"dayOfWeek","startTime","endTime","pricePerHour",priority,status)
      VALUES (md5(prefix || 'price:' || r.slug || ':' || p.slug)::uuid,field_id,p.rule_name,p.day_no,p.start_time,p.end_time,p.hourly_price,p.priority,'ACTIVE')
      ON CONFLICT (id) DO NOTHING;
    END LOOP;
  END LOOP;

  FOR r IN SELECT * FROM (VALUES
    ('today1','hc1',0,8,1,'CONFIRMED','customer-anh'),
    ('today2','hc2',0,10,1,'CONFIRMED','customer-nam'),
    ('past1','hc1',-1,17,1,'CONFIRMED','customer-bao'),
    ('past2','hc2',-2,18,1,'CONFIRMED','customer-anh'),
    ('past3','tk1',-3,9,1,'CONFIRMED','customer-nam'),
    ('past4','hc1',-4,16,2,'CONFIRMED','customer-bao'),
    ('past5','hc2',-5,19,1,'CONFIRMED','customer-anh'),
    ('past6','tk1',-6,10,1,'CONFIRMED','customer-nam'),
    ('past7','hc1',-7,18,1,'CONFIRMED','customer-bao'),
    ('past8','hc2',-8,8,1,'CONFIRMED','customer-anh'),
    ('month1','hc1',-35,17,1,'CONFIRMED','customer-nam'),
    ('month2','tk1',-65,18,1,'CONFIRMED','customer-bao'),
    ('pending1','hc1',1,18,1,'PENDING','customer-anh'),
    ('pending2','hc2',1,19,1,'PENDING','customer-nam'),
    ('pending3','tk1',2,18,1,'PENDING','customer-bao'),
    ('pending4','hc1',3,20,1,'PENDING','customer-anh'),
    ('confirmed1','hc1',1,20,1,'CONFIRMED','customer-nam'),
    ('confirmed2','tk1',2,20,1,'CONFIRMED','customer-bao'),
    ('rejected1','hc2',1,21,1,'REJECTED','customer-anh'),
    ('cancelled1','hc2',2,19,1,'CANCELLED','customer-nam')
  ) AS bookings(slug,field_slug,day_offset,start_hour,hours,booking_status,customer_slug)
  LOOP
    booking_id := md5(prefix || 'booking:' || r.slug)::uuid;
    field_id := md5(prefix || 'field:' || r.field_slug)::uuid;
    user_id := md5(prefix || 'user:' || r.customer_slug)::uuid;
    play_date := today_vn+r.day_offset;
    start_at := (play_date+make_time(r.start_hour,0,0)) AT TIME ZONE 'Asia/Ho_Chi_Minh';
    end_at := start_at+make_interval(hours=>r.hours);
    duration_minutes := r.hours*60;
    total_price := 0;
    FOR j IN 0..r.hours-1 LOOP
      SELECT pr."pricePerHour" INTO price FROM public."PricingRule" pr
      WHERE pr."fieldId"=field_id AND pr.status='ACTIVE'
        AND (pr."dayOfWeek" IS NULL OR pr."dayOfWeek"=extract(dow FROM play_date)::integer)
        AND (pr."effectiveFrom" IS NULL OR pr."effectiveFrom"<=play_date)
        AND (pr."effectiveTo" IS NULL OR pr."effectiveTo">=play_date)
        AND pr."startTime"<=make_time(r.start_hour+j,0,0)
        AND (pr."endTime"=TIME '00:00' OR pr."endTime">=make_time(r.start_hour+j+1,0,0))
      ORDER BY pr.priority DESC,(pr."dayOfWeek" IS NOT NULL) DESC,pr.id LIMIT 1;
      IF price IS NULL THEN RAISE EXCEPTION 'Khong co bang gia cho %',r.slug; END IF;
      total_price := total_price+price;
    END LOOP;
    INSERT INTO public."Booking" (id,"bookingCode","startAt","endAt","totalDuration","totalPrice",status,"customerNote","cancellationReason","confirmedBy","confirmedAt","cancelledBy","cancelledAt","userId","fieldId","createdAt","updatedAt")
    VALUES (booking_id,'MUC2-' || upper(r.slug),start_at,end_at,duration_minutes,total_price,r.booking_status::public."BookingStatus",
      'Đội bóng đặt sân, nhờ chuẩn bị áo phân đội.',
      CASE r.booking_status WHEN 'REJECTED' THEN 'Sân cần bảo dưỡng theo lịch.' WHEN 'CANCELLED' THEN 'Khách thay đổi kế hoạch.' ELSE NULL END,
      CASE WHEN r.booking_status='CONFIRMED' THEN owner_id ELSE NULL END,
      CASE WHEN r.booking_status='CONFIRMED' THEN least(start_at-INTERVAL '1 day',CURRENT_TIMESTAMP) ELSE NULL END,
      CASE WHEN r.booking_status='CANCELLED' THEN user_id ELSE NULL END,
      CASE WHEN r.booking_status='CANCELLED' THEN CURRENT_TIMESTAMP ELSE NULL END,
      user_id,field_id,least(start_at-INTERVAL '2 days',CURRENT_TIMESTAMP),CURRENT_TIMESTAMP)
    ON CONFLICT (id) DO NOTHING;
    GET DIAGNOSTICS inserted=ROW_COUNT;
    IF inserted=1 THEN
      FOR j IN 0..r.hours-1 LOOP
        SELECT pr."pricePerHour" INTO price FROM public."PricingRule" pr
        WHERE pr."fieldId"=field_id AND pr.status='ACTIVE'
          AND (pr."dayOfWeek" IS NULL OR pr."dayOfWeek"=extract(dow FROM play_date)::integer)
          AND (pr."effectiveFrom" IS NULL OR pr."effectiveFrom"<=play_date)
          AND (pr."effectiveTo" IS NULL OR pr."effectiveTo">=play_date)
          AND pr."startTime"<=make_time(r.start_hour+j,0,0)
          AND (pr."endTime"=TIME '00:00' OR pr."endTime">=make_time(r.start_hour+j+1,0,0))
        ORDER BY pr.priority DESC,(pr."dayOfWeek" IS NOT NULL) DESC,pr.id LIMIT 1;
        INSERT INTO public."BookingSlot" (id,"bookingId","startAt","endAt","unitPrice",subtotal)
        VALUES (md5(prefix || 'slot:' || r.slug || ':' || j)::uuid,booking_id,start_at+make_interval(hours=>j),start_at+make_interval(hours=>j+1),price,price);
      END LOOP;
      INSERT INTO public."BookingStatusHistory" (id,"bookingId","changedBy","newStatus",reason)
      VALUES (md5(prefix || 'history:' || r.slug)::uuid,booking_id,
        CASE WHEN r.booking_status='CANCELLED' THEN user_id ELSE owner_id END,r.booking_status::public."BookingStatus",'Dữ liệu mẫu kiểm thử Phần 2.');
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM (VALUES
    ('maintenance1','hc1',1,14,15,'Bảo dưỡng hệ thống đèn chiếu sáng'),
    ('maintenance2','hc2',2,9,11,'Bảo dưỡng mặt cỏ định kỳ')
  ) AS blocks(slug,field_slug,day_offset,start_hour,end_hour,reason)
  LOOP
    INSERT INTO public."CourtBlock" (id,"fieldId","createdBy","startAt","endAt",reason,status)
    VALUES (md5(prefix || 'block:' || r.slug)::uuid,md5(prefix || 'field:' || r.field_slug)::uuid,owner_id,
      (today_vn+r.day_offset+make_time(r.start_hour,0,0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',
      (today_vn+r.day_offset+make_time(r.end_hour,0,0)) AT TIME ZONE 'Asia/Ho_Chi_Minh',r.reason,'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  END LOOP;
END
$seed$;
COMMIT;

-- Ket qua: 6 tai khoan, 3 ho so chu san, 2 cum san, 4 san con, 28 gio hoat dong,
-- 24 quy tac gia, 20 don dat, 21 khung gia chot va 2 lich bao tri.
SELECT u.name,u.email,r.name AS role,a.status AS owner_status
FROM public."User" u
JOIN public."UserRole" ur ON ur."userId"=u.id
JOIN public."Role" r ON r.id=ur."roleId"
LEFT JOIN public."OwnerApplication" a ON a."userId"=u.id
WHERE u.id IN (SELECT md5('sportground:muc2-team-demo:v1:user:' || slug)::uuid
  FROM unnest(ARRAY['owner-approved','owner-pending','owner-rejected','customer-anh','customer-nam','customer-bao']) slug)
ORDER BY r.name,u.email;
