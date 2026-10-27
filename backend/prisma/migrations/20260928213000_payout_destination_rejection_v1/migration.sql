-- CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
ALTER TYPE "CaretakerPayoutDestinationStatus"
ADD VALUE IF NOT EXISTS 'REJECTED';

ALTER TABLE "caretaker_payout_destinations"
ADD COLUMN "rejectedAt" TIMESTAMP(3),
ADD COLUMN "rejectionReason" TEXT;
