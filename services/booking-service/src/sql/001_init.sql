-- Dữ liệu riêng của dịch vụ Đặt sân. Không có bảng sân/giá/người dùng:
-- thông tin sân và giá lấy từ dịch vụ Chủ sân qua HTTP, người dùng lấy từ JWT.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS bookings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text NOT NULL UNIQUE,
  user_id          uuid NOT NULL,
  field_id         uuid NOT NULL,
  start_at         timestamptz NOT NULL,
  end_at           timestamptz NOT NULL,
  status           text NOT NULL CHECK (status IN
                     ('HOLD', 'PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'RELEASED')),
  hold_expires_at  timestamptz,
  slot_minutes     integer,
  total_price      numeric(12, 2),
  customer_name    text,
  customer_phone   text,
  note             text,
  status_reason    text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  -- Lớp chống trùng cuối cùng: cùng một sân, hai đơn đang chiếm chỗ không được giao nhau.
  -- '[)' = tính giờ đầu, không tính giờ cuối, nên 7h-8h và 8h-9h không bị coi là trùng.
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    field_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status IN ('HOLD', 'PENDING', 'CONFIRMED'))
);

CREATE INDEX IF NOT EXISTS bookings_user_start_idx ON bookings (user_id, start_at DESC);
CREATE INDEX IF NOT EXISTS bookings_field_start_idx ON bookings (field_id, start_at);
CREATE INDEX IF NOT EXISTS bookings_hold_expiry_idx ON bookings (hold_expires_at) WHERE status = 'HOLD';

CREATE TABLE IF NOT EXISTS booking_status_history (
  id          bigserial PRIMARY KEY,
  booking_id  uuid NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  old_status  text,
  new_status  text NOT NULL,
  changed_by  uuid,
  reason      text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS booking_status_history_booking_idx ON booking_status_history (booking_id, created_at);
