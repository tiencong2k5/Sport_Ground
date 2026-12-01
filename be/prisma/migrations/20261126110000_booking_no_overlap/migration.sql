-- Chống đặt trùng lịch ở tầng database: hai đơn đang hiệu lực của cùng một sân
-- không được giao nhau về thời gian, kể cả khi có nhiều request đồng thời.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_no_overlap"
  EXCLUDE USING gist (
    "fieldId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE (status IN ('PENDING', 'CONFIRMED'));
