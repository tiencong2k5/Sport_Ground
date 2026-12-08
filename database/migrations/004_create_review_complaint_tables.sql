
CREATE TABLE "Review" (
  "id" uuid PRIMARY KEY,
  "bookingId" uuid UNIQUE NOT NULL,
  "userId" uuid NOT NULL,
  "complexId" uuid NOT NULL,
  "rating" int NOT NULL,
  "comment" text,
  "status" varchar(20) NOT NULL DEFAULT 'VISIBLE',
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "updatedAt" timestamptz NOT NULL
);

CREATE TABLE "Complaint" (
  "id" uuid PRIMARY KEY,
  "bookingId" uuid NOT NULL,
  "userId" uuid NOT NULL,
  "assignedAdminId" uuid,
  "title" varchar(200) NOT NULL,
  "description" text NOT NULL,
  "evidenceUrl" text,
  "status" varchar(30) NOT NULL DEFAULT 'OPEN',
  "resolution" text,
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "resolvedAt" timestamptz
);

-- Dùng để lưu lại toàn bộ lịch sử xử lý khiếu nại
CREATE TABLE "ComplaintHistory" (
  "id" uuid PRIMARY KEY,
  "complaintId" uuid NOT NULL,
  "changedBy" uuid,
  "oldStatus" varchar(30),
  "newStatus" varchar(30) NOT NULL,
  "note" text,
  "changedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ComplaintHistory_complaintId_fkey"
    FOREIGN KEY ("complaintId")
    REFERENCES "Complaint" ("id"),

  CONSTRAINT "ComplaintHistory_changedBy_fkey"
    FOREIGN KEY ("changedBy")
    REFERENCES "User" ("id")
);

-- Admin, khách hàng và Chủ sân có thể trao đổi trực tiếp trong quá trình giải quyết khiếu
CREATE TABLE "ComplaintMessage" (
  "id" uuid PRIMARY KEY,
  "complaintId" uuid NOT NULL,
  "senderId" uuid NOT NULL,
  "content" text NOT NULL,
  "attachmentUrl" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ComplaintMessage_complaintId_fkey"
    FOREIGN KEY ("complaintId")
    REFERENCES "Complaint" ("id"),

  CONSTRAINT "ComplaintMessage_senderId_fkey"
    FOREIGN KEY ("senderId")
    REFERENCES "User" ("id")
);


CREATE TABLE "Notification" (
  "id" uuid PRIMARY KEY,
  "userId" uuid NOT NULL,
  "title" varchar(200) NOT NULL,
  "content" text NOT NULL,
  "type" varchar(50) NOT NULL,
  "referenceId" uuid,
  "referenceType" varchar(50),
  "isRead" boolean NOT NULL DEFAULT false,
  "createdAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX ON "UserRole" ("userId", "roleId");

CREATE UNIQUE INDEX ON "SportField" ("complexId", "code");

CREATE INDEX ON "Booking" ("fieldId", "startAt", "endAt");

CREATE INDEX ON "Booking" ("userId", "startAt");

CREATE INDEX ON "BookingSlot" ("bookingId", "startAt");

COMMENT ON TABLE "User" IS 'Thông tin tài khoản người dùng';

COMMENT ON TABLE "UserRole" IS 'Một người dùng có thể có nhiều vai trò';

COMMENT ON TABLE "SportField" IS 'Sân con thuộc một cụm sân, khách hàng đặt sân này';

COMMENT ON TABLE "Booking" IS 'Mỗi booking đặt một sân trong một khoảng thời gian liên tục';

COMMENT ON TABLE "BookingSlot" IS 'Lưu chi tiết khung giờ và giá tại thời điểm đặt';

COMMENT ON TABLE "BookingHold" IS 'Giữ chỗ tạm thời, mặc định 5 phút';

COMMENT ON TABLE "Notification" IS 'referenceId và referenceType là quan hệ đa hình';

ALTER TABLE "UserRole" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "UserRole" ADD FOREIGN KEY ("roleId") REFERENCES "Role" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "OwnerApplication" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "OwnerApplication" ADD FOREIGN KEY ("reviewedBy") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "CourtComplex" ADD FOREIGN KEY ("ownerId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "SportField" ADD FOREIGN KEY ("complexId") REFERENCES "CourtComplex" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "SportField" ADD FOREIGN KEY ("sportTypeId") REFERENCES "SportType" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "OperatingHour" ADD FOREIGN KEY ("fieldId") REFERENCES "SportField" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "PricingRule" ADD FOREIGN KEY ("fieldId") REFERENCES "SportField" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "CourtBlock" ADD FOREIGN KEY ("fieldId") REFERENCES "SportField" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "CourtBlock" ADD FOREIGN KEY ("createdBy") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Booking" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Booking" ADD FOREIGN KEY ("fieldId") REFERENCES "SportField" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Booking" ADD FOREIGN KEY ("confirmedBy") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Booking" ADD FOREIGN KEY ("cancelledBy") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "BookingSlot" ADD FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "BookingHold" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "BookingHold" ADD FOREIGN KEY ("fieldId") REFERENCES "SportField" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "BookingHold" ADD FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "BookingStatusHistory" ADD FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "BookingStatusHistory" ADD FOREIGN KEY ("changedBy") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Review" ADD CONSTRAINT "Review_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Review" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Review" ADD FOREIGN KEY ("complexId") REFERENCES "CourtComplex" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Complaint" ADD FOREIGN KEY ("bookingId") REFERENCES "Booking" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Complaint" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Complaint" ADD FOREIGN KEY ("assignedAdminId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "Notification" ADD FOREIGN KEY ("userId") REFERENCES "User" ("id") DEFERRABLE INITIALLY IMMEDIATE;
