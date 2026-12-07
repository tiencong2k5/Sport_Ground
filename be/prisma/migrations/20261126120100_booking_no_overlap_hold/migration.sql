-- Đơn giữ chỗ (HOLD) cũng chiếm khung giờ. Tách migration riêng vì Postgres không cho
-- dùng giá trị enum vừa thêm trong cùng transaction với ALTER TYPE ... ADD VALUE.
-- Đơn HOLD hết hạn được xóa trước khi đặt khung giờ đó (xem BookingsService).
ALTER TABLE "Booking" DROP CONSTRAINT "Booking_no_overlap";

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_no_overlap"
  EXCLUDE USING gist (
    "fieldId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
  )
  WHERE (status IN ('HOLD', 'PENDING', 'CONFIRMED'));
