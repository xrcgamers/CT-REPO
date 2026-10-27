ALTER TABLE "contracts"
ADD COLUMN IF NOT EXISTS "carePlanSnapshot" JSONB;
