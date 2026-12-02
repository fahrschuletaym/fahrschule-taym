-- Additive MPU tables. Run once against the intended database.
CREATE TYPE "MpuRequestStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "mpu_requests" (
  "id" TEXT PRIMARY KEY,
  "reference" TEXT NOT NULL UNIQUE,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "birthDate" DATE,
  "birthPlace" TEXT,
  "categories" TEXT[] NOT NULL,
  "reasons" TEXT[] NOT NULL,
  "otherReason" TEXT,
  "photoUrl" TEXT NOT NULL,
  "signatureUrl" TEXT NOT NULL,
  "totalPrice" DECIMAL(10,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "status" "MpuRequestStatus" NOT NULL DEFAULT 'PENDING',
  "privacyAccepted" BOOLEAN NOT NULL,
  "consentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "clientEmailSent" BOOLEAN NOT NULL DEFAULT false,
  "adminEmailSent" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "mpu_requests_email_idx" ON "mpu_requests"("email");
CREATE INDEX "mpu_requests_status_idx" ON "mpu_requests"("status");
CREATE INDEX "mpu_requests_createdAt_idx" ON "mpu_requests"("createdAt");
CREATE TABLE "mpu_documents" (
  "id" TEXT PRIMARY KEY,
  "requestId" TEXT NOT NULL REFERENCES "mpu_requests"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('photo', 'signature')),
  "mimeType" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  UNIQUE ("requestId", "kind")
);
