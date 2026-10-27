-- CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
ALTER TABLE "caretaker_payout_destinations"
ADD COLUMN "bankBranchCode" TEXT;

UPDATE "caretaker_payout_destinations"
SET
  "status" = 'PENDING_VERIFICATION',
  "verifiedAt" = NULL
WHERE
  "type" = 'BANK'
  AND "status" = 'ACTIVE';
