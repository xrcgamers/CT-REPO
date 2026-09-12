ALTER TYPE "ContractStatus" ADD VALUE IF NOT EXISTS 'PENDING_STAFF_APPROVAL' AFTER 'DRAFT';

ALTER TABLE "contracts"
  ADD COLUMN "recipientName" TEXT,
  ADD COLUMN "activityNames" JSONB,
  ADD COLUMN "sameCaretakerPreferred" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN "approvedById" TEXT,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "approvalNotes" TEXT;

UPDATE "contracts"
SET "recipientName" = 'Care recipient',
    "activityNames" = '[]'::jsonb
WHERE "recipientName" IS NULL OR "activityNames" IS NULL;

ALTER TABLE "contracts"
  ALTER COLUMN "recipientName" SET NOT NULL,
  ALTER COLUMN "activityNames" SET NOT NULL;
