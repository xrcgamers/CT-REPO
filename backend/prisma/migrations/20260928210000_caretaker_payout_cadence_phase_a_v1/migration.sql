-- CARETAKE_PAYOUT_CADENCE_PHASE_A_V1
CREATE TYPE "CaretakerPayoutCadence" AS ENUM (
  'AFTER_EACH_SESSION',
  'WEEKLY'
);

ALTER TABLE "caretaker_profiles"
ADD COLUMN "payoutCadence" "CaretakerPayoutCadence" NOT NULL DEFAULT 'WEEKLY';
