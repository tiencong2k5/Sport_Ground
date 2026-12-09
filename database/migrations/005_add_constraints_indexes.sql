
-- Migration: add_booking_overlap_constraint.sql

-- 1. Enable GIST support for equality comparisons
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 2. Validate booking time
ALTER TABLE "Booking"
ADD CONSTRAINT "Booking_valid_time_check"
CHECK ("endAt" > "startAt");

-- 3. Prevent overlapping bookings on the same field
ALTER TABLE "Booking"
ADD CONSTRAINT "Booking_no_overlap"
EXCLUDE USING GIST (
    "fieldId" WITH =,
    tstzrange("startAt", "endAt", '[)') WITH &&
)
WHERE (
    "status" IN (
        'PENDING',
        'CONFIRMED',
        'COMPLETED'
    )
);
