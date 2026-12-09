CREATE TYPE "BookingStatus" AS ENUM (
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'REJECTED'
);

CREATE TYPE "HoldStatus" AS ENUM (
  'ACTIVE',
  'CONVERTED',
  'EXPIRED',
  'RELEASED'
);



CREATE TABLE "User" (
  "id" uuid PRIMARY KEY,
  "email" text UNIQUE NOT NULL,
  "name" text NOT NULL,
  "phone" varchar(20),
  "passwordHash" text NOT NULL,
  "avatar_url" text,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "createdAt" timestamp NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  "updatedAt" timestamp NOT NULL
);

CREATE TABLE "Role" (
  "id" uuid PRIMARY KEY,
  "name" varchar(30) UNIQUE NOT NULL,
  "description" text
);

CREATE TABLE "UserRole" (
  "id" uuid PRIMARY KEY,
  "userId" uuid NOT NULL,
  "roleId" uuid NOT NULL,
  "assignedAt" timestamptz NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);