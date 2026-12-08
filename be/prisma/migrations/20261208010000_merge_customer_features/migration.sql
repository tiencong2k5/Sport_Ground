-- Preserve customer contact details and field/venue photos on the Admin schema.
ALTER TABLE "Booking" ADD COLUMN "contactName" TEXT, ADD COLUMN "contactPhone" TEXT;
ALTER TABLE "SportField" ADD COLUMN "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "CourtComplex" ADD COLUMN "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_no_overlap"
EXCLUDE USING gist ("fieldId" WITH =, tstzrange("startAt", "endAt", '[)') WITH &&)
WHERE ("status" IN ('PENDING', 'CONFIRMED'));
