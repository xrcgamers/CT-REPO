-- CreateEnum
CREATE TYPE "ContractSessionPayoutStatus" AS ENUM ('PENDING', 'EARNED', 'PROCESSING', 'PAID', 'FAILED', 'HELD', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ContractOvertimeChargeStatus" AS ENUM ('NOT_REQUIRED', 'PAYMENT_REQUIRED', 'PENDING_PAYMENT', 'PAID', 'CANCELLED', 'REFUNDED');

-- CreateTable
CREATE TABLE "contract_client_payments" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "contractBillingPeriodId" TEXT,
    "overtimeChargeId" TEXT,
    "clientId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "amount" INTEGER NOT NULL,
    "provider" "TransactionProvider" NOT NULL DEFAULT 'FLUTTERWAVE',
    "providerTransactionId" TEXT,
    "providerReference" TEXT,
    "status" "TransactionStatus" NOT NULL DEFAULT 'CREATED',
    "checkoutUrl" TEXT,
    "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "providerPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_client_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_overtime_charges" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "contractSessionId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "requestedMinutes" INTEGER NOT NULL,
    "normalPaidMinutes" INTEGER NOT NULL,
    "freeThresholdMinutes" INTEGER NOT NULL,
    "billableMinutes" INTEGER NOT NULL,
    "overtimeHourlyRate" INTEGER NOT NULL,
    "amountDue" INTEGER NOT NULL,
    "amountPaid" INTEGER NOT NULL DEFAULT 0,
    "status" "ContractOvertimeChargeStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "paymentRequiredAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_overtime_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_session_payouts" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "contractSessionId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "baseGrossAmount" INTEGER NOT NULL,
    "overtimeGrossAmount" INTEGER NOT NULL DEFAULT 0,
    "grossAmount" INTEGER NOT NULL,
    "caretakeFeePercent" DECIMAL(5,2) NOT NULL,
    "caretakeFeeAmount" INTEGER NOT NULL,
    "netPayoutAmount" INTEGER NOT NULL,
    "status" "ContractSessionPayoutStatus" NOT NULL DEFAULT 'PENDING',
    "earnedAt" TIMESTAMP(3),
    "processingAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "heldAt" TIMESTAMP(3),
    "provider" "TransactionProvider",
    "providerTransferId" TEXT,
    "providerReference" TEXT,
    "failureReason" TEXT,
    "holdReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_session_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contract_client_payments_publicCode_key" ON "contract_client_payments"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "contract_client_payments_providerTransactionId_key" ON "contract_client_payments"("providerTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "contract_client_payments_providerReference_key" ON "contract_client_payments"("providerReference");

-- CreateIndex
CREATE INDEX "contract_client_payments_contractId_idx" ON "contract_client_payments"("contractId");

-- CreateIndex
CREATE INDEX "contract_client_payments_contractBillingPeriodId_idx" ON "contract_client_payments"("contractBillingPeriodId");

-- CreateIndex
CREATE INDEX "contract_client_payments_overtimeChargeId_idx" ON "contract_client_payments"("overtimeChargeId");

-- CreateIndex
CREATE INDEX "contract_client_payments_clientId_idx" ON "contract_client_payments"("clientId");

-- CreateIndex
CREATE INDEX "contract_client_payments_status_idx" ON "contract_client_payments"("status");

-- CreateIndex
CREATE INDEX "contract_client_payments_createdAt_idx" ON "contract_client_payments"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "contract_overtime_charges_contractSessionId_key" ON "contract_overtime_charges"("contractSessionId");

-- CreateIndex
CREATE INDEX "contract_overtime_charges_contractId_idx" ON "contract_overtime_charges"("contractId");

-- CreateIndex
CREATE INDEX "contract_overtime_charges_status_idx" ON "contract_overtime_charges"("status");

-- CreateIndex
CREATE UNIQUE INDEX "contract_session_payouts_contractSessionId_key" ON "contract_session_payouts"("contractSessionId");

-- CreateIndex
CREATE INDEX "contract_session_payouts_contractId_idx" ON "contract_session_payouts"("contractId");

-- CreateIndex
CREATE INDEX "contract_session_payouts_caretakerId_idx" ON "contract_session_payouts"("caretakerId");

-- CreateIndex
CREATE INDEX "contract_session_payouts_status_idx" ON "contract_session_payouts"("status");

-- CreateIndex
CREATE INDEX "contract_session_payouts_earnedAt_idx" ON "contract_session_payouts"("earnedAt");

-- AddForeignKey
ALTER TABLE "contract_client_payments" ADD CONSTRAINT "contract_client_payments_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_client_payments" ADD CONSTRAINT "contract_client_payments_contractBillingPeriodId_fkey" FOREIGN KEY ("contractBillingPeriodId") REFERENCES "contract_billing_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_client_payments" ADD CONSTRAINT "contract_client_payments_overtimeChargeId_fkey" FOREIGN KEY ("overtimeChargeId") REFERENCES "contract_overtime_charges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_client_payments" ADD CONSTRAINT "contract_client_payments_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_overtime_charges" ADD CONSTRAINT "contract_overtime_charges_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_overtime_charges" ADD CONSTRAINT "contract_overtime_charges_contractSessionId_fkey" FOREIGN KEY ("contractSessionId") REFERENCES "contract_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_session_payouts" ADD CONSTRAINT "contract_session_payouts_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_session_payouts" ADD CONSTRAINT "contract_session_payouts_contractSessionId_fkey" FOREIGN KEY ("contractSessionId") REFERENCES "contract_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_session_payouts" ADD CONSTRAINT "contract_session_payouts_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
