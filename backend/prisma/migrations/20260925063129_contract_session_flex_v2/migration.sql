-- AlterTable
ALTER TABLE "contract_sessions" ADD COLUMN     "timeChangePreviousStatus" "ContractSessionStatus",
ADD COLUMN     "timeChangeRejectedAt" TIMESTAMP(3),
ADD COLUMN     "timeChangeRejectionReason" TEXT;
