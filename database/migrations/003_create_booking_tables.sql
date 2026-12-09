
CREATE TABLE "Booking" (
  "id" uuid PRIMARY KEY,
  "bookingCode" varchar(50) UNIQUE NOT NULL,
  "startAt" timestamptz NOT NULL,
  "endAt" timestamptz NOT NULL,
  "totalDuration" int NOT NULL,
  "totalPrice" decimal(12,2) NOT NULL,
  "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
  "customerNote" text,
  "cancellationReason" text,
  "confirmedBy" uuid,
  "confirmedAt" timestamptz,
  "cancelledBy" uuid,
  "cancelledAt" timestamptz,
  "completedAt" timestamptz,
  "userId" uuid NOT NULL,
  "fieldId" uuid NOT NULL,
  "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "updatedAt" timestamp NOT NULL
);

CREATE TABLE "BookingSlot" (
  "id" uuid PRIMARY KEY,
  "bookingId" uuid NOT NULL,
  "startAt" timestamptz NOT NULL,
  "endAt" timestamptz NOT NULL,
  "unitPrice" decimal(12,2) NOT NULL,
  "subtotal" decimal(12,2) NOT NULL
);

CREATE TABLE "BookingHold" (
  "id" uuid PRIMARY KEY,
  "userId" uuid NOT NULL,
  "fieldId" uuid NOT NULL,
  "startAt" timestamptz NOT NULL,
  "endAt" timestamptz NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "status" "HoldStatus" NOT NULL DEFAULT 'ACTIVE',
  "bookingId" uuid,
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE TABLE "BookingStatusHistory" (
  "id" uuid PRIMARY KEY,
  "bookingId" uuid NOT NULL,
  "changedBy" uuid,
  "oldStatus" "BookingStatus",
  "newStatus" "BookingStatus" NOT NULL,
  "reason" text,
  "changedAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
