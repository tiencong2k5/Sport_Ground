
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