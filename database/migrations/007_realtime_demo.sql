CREATE TABLE "RealtimeDemo" (
  "id" uuid PRIMARY KEY,
  "message" varchar(180) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
