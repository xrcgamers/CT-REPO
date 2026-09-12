-- AlterTable
ALTER TABLE "contract_sessions" ADD COLUMN     "reliefRequestReason" TEXT;

-- AlterTable
ALTER TABLE "pricing_policies" ADD COLUMN     "contractPricingRules" JSONB;
