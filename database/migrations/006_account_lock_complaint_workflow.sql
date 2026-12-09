CREATE TABLE IF NOT EXISTS "ComplaintHistory" (
  "id" uuid PRIMARY KEY,
  "complaintId" uuid NOT NULL,
  "changedBy" uuid,
  "oldStatus" varchar(30),
  "newStatus" varchar(30) NOT NULL,
  "note" text,
  "changedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ComplaintHistory_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id"),
  CONSTRAINT "ComplaintHistory_changedBy_fkey"
    FOREIGN KEY ("changedBy") REFERENCES "User" ("id")
);

CREATE TABLE IF NOT EXISTS "ComplaintMessage" (
  "id" uuid PRIMARY KEY,
  "complaintId" uuid NOT NULL,
  "senderId" uuid NOT NULL,
  "content" text NOT NULL,
  "attachmentUrl" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ComplaintMessage_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id"),
  CONSTRAINT "ComplaintMessage_senderId_fkey"
    FOREIGN KEY ("senderId") REFERENCES "User" ("id")
);

CREATE TABLE IF NOT EXISTS "UserStatusHistory" (
  "id" uuid PRIMARY KEY,
  "userId" uuid NOT NULL,
  "changedBy" uuid NOT NULL,
  "oldStatus" varchar(20) NOT NULL,
  "newStatus" varchar(20) NOT NULL,
  "reason" text,
  "changedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserStatusHistory_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User" ("id"),
  CONSTRAINT "UserStatusHistory_changedBy_fkey"
    FOREIGN KEY ("changedBy") REFERENCES "User" ("id")
);

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "tokenVersion" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lockedAt" timestamptz,
  ADD COLUMN IF NOT EXISTS "lockedReason" text,
  ADD COLUMN IF NOT EXISTS "lockedById" uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'User_lockedById_fkey'
  ) THEN
    ALTER TABLE "User"
      ADD CONSTRAINT "User_lockedById_fkey"
      FOREIGN KEY ("lockedById") REFERENCES "User" ("id");
  END IF;
END $$;

ALTER TABLE "SportField"
  ADD COLUMN IF NOT EXISTS "ownerSuspended" boolean NOT NULL DEFAULT false;

ALTER TABLE "Complaint"
  ALTER COLUMN "bookingId" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "category" varchar(40) NOT NULL DEFAULT 'OTHER';

UPDATE "User"
SET "tokenVersion" = 1
WHERE "status" IN ('LOCKED', 'BLOCKED') AND "tokenVersion" = 0;

CREATE INDEX IF NOT EXISTS "Complaint_status_createdAt_idx"
  ON "Complaint" ("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Complaint_category_createdAt_idx"
  ON "Complaint" ("category", "createdAt");
CREATE INDEX IF NOT EXISTS "Complaint_bookingId_idx"
  ON "Complaint" ("bookingId");
CREATE INDEX IF NOT EXISTS "ComplaintHistory_complaintId_changedAt_idx"
  ON "ComplaintHistory" ("complaintId", "changedAt");
CREATE INDEX IF NOT EXISTS "ComplaintMessage_complaintId_createdAt_idx"
  ON "ComplaintMessage" ("complaintId", "createdAt");
CREATE INDEX IF NOT EXISTS "UserStatusHistory_userId_changedAt_idx"
  ON "UserStatusHistory" ("userId", "changedAt");
