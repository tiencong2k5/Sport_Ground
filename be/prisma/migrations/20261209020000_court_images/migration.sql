CREATE TABLE IF NOT EXISTS "CourtImage" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "complexId" UUID,
    "fieldId" UUID,
    "imageUrl" TEXT NOT NULL,
    "publicId" VARCHAR(255) NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT FALSE,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CourtImage_complexId_fkey') THEN
        ALTER TABLE "CourtImage" ADD CONSTRAINT "CourtImage_complexId_fkey"
            FOREIGN KEY ("complexId") REFERENCES "CourtComplex" ("id") ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CourtImage_fieldId_fkey') THEN
        ALTER TABLE "CourtImage" ADD CONSTRAINT "CourtImage_fieldId_fkey"
            FOREIGN KEY ("fieldId") REFERENCES "SportField" ("id") ON DELETE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CourtImage_owner_check') THEN
        ALTER TABLE "CourtImage" ADD CONSTRAINT "CourtImage_owner_check"
            CHECK (("complexId" IS NOT NULL AND "fieldId" IS NULL) OR ("complexId" IS NULL AND "fieldId" IS NOT NULL));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CourtImage_displayOrder_check') THEN
        ALTER TABLE "CourtImage" ADD CONSTRAINT "CourtImage_displayOrder_check"
            CHECK ("displayOrder" >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "CourtImage_complexId_idx" ON "CourtImage" ("complexId");
CREATE INDEX IF NOT EXISTS "CourtImage_fieldId_idx" ON "CourtImage" ("fieldId");
CREATE UNIQUE INDEX IF NOT EXISTS "CourtImage_one_primary_per_complex"
    ON "CourtImage" ("complexId") WHERE "complexId" IS NOT NULL AND "isPrimary" = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS "CourtImage_one_primary_per_field"
    ON "CourtImage" ("fieldId") WHERE "fieldId" IS NOT NULL AND "isPrimary" = TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS "CourtImage_complex_image_unique"
    ON "CourtImage" ("complexId", "imageUrl") WHERE "complexId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "CourtImage_field_image_unique"
    ON "CourtImage" ("fieldId", "imageUrl") WHERE "fieldId" IS NOT NULL;
