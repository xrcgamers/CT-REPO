/*
  Warnings:

  - A unique constraint covering the columns `[contractId,periodStart]` on the table `contract_billing_periods` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ContractBillingPeriodStatus" AS ENUM ('OPEN', 'READY_FOR_PAYMENT', 'PARTIALLY_PAID', 'PAID', 'VOID');

-- AlterTable
ALTER TABLE "contract_billing_periods" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "readyAt" TIMESTAMP(3),
ADD COLUMN     "status" "ContractBillingPeriodStatus" NOT NULL DEFAULT 'OPEN',
ALTER COLUMN "dueAt" DROP NOT NULL;

-- CreateTable
CREATE TABLE "contract_billing_allocations" (
    "id" TEXT NOT NULL,
    "contractBillingPeriodId" TEXT NOT NULL,
    "contractSessionId" TEXT NOT NULL,
    "caretakerId" TEXT,
    "serviceDate" TIMESTAMP(3) NOT NULL,
    "segmentStartAt" TIMESTAMP(3) NOT NULL,
    "segmentEndAt" TIMESTAMP(3) NOT NULL,
    "allocatedMinutes" INTEGER NOT NULL,
    "plannedAmount" INTEGER NOT NULL,
    "chargeableAmount" INTEGER NOT NULL DEFAULT 0,
    "chargeable" BOOLEAN NOT NULL DEFAULT false,
    "chargeReason" TEXT,
    "sessionStatus" "ContractSessionStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_billing_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contract_billing_allocations_contractBillingPeriodId_idx" ON "contract_billing_allocations"("contractBillingPeriodId");

-- CreateIndex
CREATE INDEX "contract_billing_allocations_contractSessionId_idx" ON "contract_billing_allocations"("contractSessionId");

-- CreateIndex
CREATE INDEX "contract_billing_allocations_caretakerId_idx" ON "contract_billing_allocations"("caretakerId");

-- CreateIndex
CREATE INDEX "contract_billing_allocations_serviceDate_idx" ON "contract_billing_allocations"("serviceDate");

-- CreateIndex
CREATE UNIQUE INDEX "contract_billing_allocations_contractBillingPeriodId_contra_key" ON "contract_billing_allocations"("contractBillingPeriodId", "contractSessionId", "segmentStartAt");

-- CreateIndex
CREATE INDEX "contract_billing_periods_status_idx" ON "contract_billing_periods"("status");

-- CreateIndex
CREATE UNIQUE INDEX "contract_billing_periods_contractId_periodStart_key" ON "contract_billing_periods"("contractId", "periodStart");

-- AddForeignKey
ALTER TABLE "contract_billing_allocations" ADD CONSTRAINT "contract_billing_allocations_contractBillingPeriodId_fkey" FOREIGN KEY ("contractBillingPeriodId") REFERENCES "contract_billing_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_billing_allocations" ADD CONSTRAINT "contract_billing_allocations_contractSessionId_fkey" FOREIGN KEY ("contractSessionId") REFERENCES "contract_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
