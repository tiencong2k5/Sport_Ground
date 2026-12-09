
CREATE TABLE "OwnerApplication" (
  "id" uuid PRIMARY KEY,
  "userId" uuid NOT NULL,
  "businessName" varchar(200) NOT NULL,
  "representativeName" varchar(150) NOT NULL,
  "businessAddress" text NOT NULL,
  "businessPhone" varchar(20) NOT NULL,
  "description" text,
  "documentUrl" text,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "reviewedBy" uuid,
  "reviewReason" text,
  "submittedAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "reviewedAt" timestamptz
);

CREATE TABLE "SportType" (
  "id" uuid PRIMARY KEY,
  "name" varchar(100) UNIQUE NOT NULL,
  "description" text,
  "iconUrl" text,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE "CourtComplex" (
  "id" uuid PRIMARY KEY,
  "ownerId" uuid NOT NULL,
  "name" varchar(200) NOT NULL,
  "description" text,
  "address" text NOT NULL,
  "province" varchar(100),
  "district" varchar(100),
  "ward" varchar(100),
  "latitude" decimal(10,7),
  "longitude" decimal(10,7),
  "phone" varchar(20),
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "updatedAt" timestamptz NOT NULL
);

CREATE TABLE "SportField" (
  "id" uuid PRIMARY KEY,
  "complexId" uuid NOT NULL,
  "sportTypeId" uuid NOT NULL,
  "name" varchar(150) NOT NULL,
  "code" varchar(50) NOT NULL,
  "description" text,
  "capacity" int,
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "updatedAt" timestamptz NOT NULL
);



-- =====================================================
-- COURT IMAGE
-- Lưu hình ảnh của cụm sân và sân con trên Cloudinary
-- =====================================================

CREATE TABLE "CourtImage" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Ảnh thuộc cụm sân hoặc sân con
    "complexId" UUID,
    "fieldId" UUID,

    -- Thông tin Cloudinary
    "imageUrl" TEXT NOT NULL,
    "publicId" VARCHAR(255) NOT NULL,

    -- Quản lý hiển thị
    "isPrimary" BOOLEAN NOT NULL DEFAULT FALSE,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Quan hệ với CourtComplex
    CONSTRAINT "CourtImage_complexId_fkey"
        FOREIGN KEY ("complexId")
        REFERENCES "CourtComplex" ("id")
        ON DELETE CASCADE,

    -- Quan hệ với SportField
    CONSTRAINT "CourtImage_fieldId_fkey"
        FOREIGN KEY ("fieldId")
        REFERENCES "SportField" ("id")
        ON DELETE CASCADE,

    -- Một ảnh chỉ thuộc về một đối tượng:
    -- hoặc CourtComplex, hoặc SportField
    CONSTRAINT "CourtImage_owner_check"
        CHECK (
            ("complexId" IS NOT NULL AND "fieldId" IS NULL)
            OR
            ("complexId" IS NULL AND "fieldId" IS NOT NULL)
        ),

    CONSTRAINT "CourtImage_displayOrder_check"
        CHECK ("displayOrder" >= 0)
);

-- =====================================================
-- INDEXES
-- =====================================================

CREATE INDEX "CourtImage_complexId_idx"
ON "CourtImage" ("complexId");

CREATE INDEX "CourtImage_fieldId_idx"
ON "CourtImage" ("fieldId");

-- Mỗi cụm sân chỉ có tối đa một ảnh đại diện
CREATE UNIQUE INDEX "CourtImage_one_primary_per_complex"
ON "CourtImage" ("complexId")
WHERE "complexId" IS NOT NULL AND "isPrimary" = TRUE;

-- Mỗi sân con chỉ có tối đa một ảnh đại diện
CREATE UNIQUE INDEX "CourtImage_one_primary_per_field"
ON "CourtImage" ("fieldId")
WHERE "fieldId" IS NOT NULL AND "isPrimary" = TRUE;

-- Không lưu trùng URL trong cùng một cụm sân
CREATE UNIQUE INDEX "CourtImage_complex_image_unique"
ON "CourtImage" ("complexId", "imageUrl")
WHERE "complexId" IS NOT NULL;

-- Không lưu trùng URL trong cùng một sân con
CREATE UNIQUE INDEX "CourtImage_field_image_unique"
ON "CourtImage" ("fieldId", "imageUrl")
WHERE "fieldId" IS NOT NULL;

COMMENT ON TABLE "CourtImage"
IS 'Lưu URL và thông tin quản lý hình ảnh Cloudinary của cụm sân và sân con';



CREATE TABLE "OperatingHour" (
  "id" uuid PRIMARY KEY,
  "fieldId" uuid NOT NULL,
  "dayOfWeek" int NOT NULL,
  "openTime" time NOT NULL,
  "closeTime" time NOT NULL,
  "slotDuration" int NOT NULL DEFAULT 60,
  "isClosed" boolean NOT NULL DEFAULT false
);

CREATE TABLE "PricingRule" (
  "id" uuid PRIMARY KEY,
  "fieldId" uuid NOT NULL,
  "name" varchar(150) NOT NULL,
  "dayOfWeek" int,
  "startTime" time NOT NULL,
  "endTime" time NOT NULL,
  "pricePerHour" decimal(12,2) NOT NULL,
  "effectiveFrom" date,
  "effectiveTo" date,
  "priority" int NOT NULL DEFAULT 0,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE TABLE "CourtBlock" (
  "id" uuid PRIMARY KEY,
  "fieldId" uuid NOT NULL,
  "createdBy" uuid NOT NULL,
  "startAt" timestamptz NOT NULL,
  "endAt" timestamptz NOT NULL,
  "reason" text,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);