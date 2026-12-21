-- Booking is the only writer of booking state. Owner receives ordered read
-- projections through HTTP; there is no connection to Owner's database here.
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK
  (status IN ('HOLD','PENDING','CONFIRMED','COMPLETED','REJECTED','CANCELLED','EXPIRED','RELEASED'));
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_email text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS field_snapshot jsonb;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS price_segments jsonb;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS quote_version text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS booking_projection_outbox (
  id bigserial PRIMARY KEY,
  booking_id uuid NOT NULL,
  revision bigint NOT NULL,
  payload jsonb NOT NULL,
  delivered_at timestamptz,
  UNIQUE (booking_id, revision)
);
CREATE INDEX IF NOT EXISTS projection_pending_idx ON booking_projection_outbox(id) WHERE delivered_at IS NULL;

CREATE OR REPLACE FUNCTION booking_advance_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN NEW.revision := OLD.revision + 1; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS booking_revision ON bookings;
CREATE TRIGGER booking_revision BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION booking_advance_revision();

CREATE OR REPLACE FUNCTION booking_enqueue_projection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO booking_projection_outbox(booking_id, revision, payload)
    VALUES (NEW.id, NEW.revision, to_jsonb(NEW)) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS booking_projection ON bookings;
CREATE TRIGGER booking_projection AFTER INSERT OR UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION booking_enqueue_projection();
INSERT INTO booking_projection_outbox(booking_id, revision, payload)
  SELECT id, revision, to_jsonb(bookings) FROM bookings ON CONFLICT DO NOTHING;
