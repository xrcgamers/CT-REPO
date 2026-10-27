-- Immutable care-plan snapshot for recurring contracts.
ALTER TABLE "contracts"
ADD COLUMN IF NOT EXISTS "carePlanSnapshot" JSONB;
