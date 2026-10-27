-- CareTake Contract Finance Hardening V1
-- Additive only. Existing contract payout rows are preserved.

ALTER TABLE "contract_session_payouts"
  ADD COLUMN "payoutDestinationSnapshot" JSONB,
  ADD COLUMN "transferClaimedAt" TIMESTAMP(3),
  ADD COLUMN "lastReconciledAt" TIMESTAMP(3);

CREATE TABLE "contract_payout_supplements" (
  "id" TEXT NOT NULL,
  "contractSessionPayoutId" TEXT NOT NULL,
  "contractSessionId" TEXT NOT NULL,
  "caretakerId" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'UGX',

  "grossAmount" INTEGER NOT NULL,
  "caretakeFeePercent" DECIMAL(5,2) NOT NULL,
  "caretakeFeeAmount" INTEGER NOT NULL,
  "netPayoutAmount" INTEGER NOT NULL,

  "reason" TEXT NOT NULL,
  "status" "ContractSessionPayoutStatus" NOT NULL DEFAULT 'EARNED',

  "earnedAt" TIMESTAMP(3),
  "processingAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "heldAt" TIMESTAMP(3),

  "provider" "TransactionProvider",
  "providerTransferId" TEXT,
  "providerReference" TEXT,

  "payoutDestinationSnapshot" JSONB,
  "transferClaimedAt" TIMESTAMP(3),
  "lastReconciledAt" TIMESTAMP(3),

  "failureReason" TEXT,
  "holdReason" TEXT,

  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "contract_payout_supplements_pkey"
    PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX
  "contract_payout_supplements_contractSessionPayoutId_reason_key"
  ON "contract_payout_supplements"("contractSessionPayoutId", "reason");

CREATE INDEX
  "contract_payout_supplements_contractSessionId_idx"
  ON "contract_payout_supplements"("contractSessionId");

CREATE INDEX
  "contract_payout_supplements_caretakerId_idx"
  ON "contract_payout_supplements"("caretakerId");

CREATE INDEX
  "contract_payout_supplements_status_idx"
  ON "contract_payout_supplements"("status");

CREATE INDEX
  "contract_payout_supplements_earnedAt_idx"
  ON "contract_payout_supplements"("earnedAt");

ALTER TABLE "contract_payout_supplements"
  ADD CONSTRAINT "contract_payout_supplements_contractSessionPayoutId_fkey"
  FOREIGN KEY ("contractSessionPayoutId")
  REFERENCES "contract_session_payouts"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;
