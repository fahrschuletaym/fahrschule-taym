-- Existing requests remain valid when birth details are not provided.
ALTER TABLE "mpu_requests"
  ADD COLUMN IF NOT EXISTS "birthDate" DATE,
  ADD COLUMN IF NOT EXISTS "birthPlace" TEXT;
