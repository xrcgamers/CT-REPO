-- CreateEnum
CREATE TYPE "CaretakerPayoutMethodType" AS ENUM ('MOBILE_MONEY', 'BANK');

-- CreateEnum
CREATE TYPE "MobileMoneyProvider" AS ENUM ('MTN_MOMO', 'AIRTEL_MONEY');

-- CreateEnum
CREATE TYPE "CaretakerPayoutDestinationStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'DISABLED');

-- CreateTable
CREATE TABLE "caretaker_payout_destinations" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "type" "CaretakerPayoutMethodType" NOT NULL,
    "status" "CaretakerPayoutDestinationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "currency" TEXT NOT NULL DEFAULT 'UGX',
    "mobileMoneyProvider" "MobileMoneyProvider",
    "mobileMoneyNumber" TEXT,
    "mobileMoneyName" TEXT,
    "bankName" TEXT,
    "bankCode" TEXT,
    "bankAccountNumber" TEXT,
    "bankAccountName" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "disabledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_payout_destinations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "caretaker_payout_destinations_caretakerId_idx" ON "caretaker_payout_destinations"("caretakerId");

-- CreateIndex
CREATE INDEX "caretaker_payout_destinations_caretakerId_status_idx" ON "caretaker_payout_destinations"("caretakerId", "status");

-- CreateIndex
CREATE INDEX "caretaker_payout_destinations_caretakerId_isDefault_idx" ON "caretaker_payout_destinations"("caretakerId", "isDefault");

-- AddForeignKey
ALTER TABLE "caretaker_payout_destinations" ADD CONSTRAINT "caretaker_payout_destinations_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
