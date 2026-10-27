-- CARETAKE_PRICING_BACKBONE_V2_1
ALTER TABLE "pricing_discount_rules"
  ADD COLUMN IF NOT EXISTS "minimumActivities" INTEGER,
  ADD COLUMN IF NOT EXISTS "appliesToActivitySubtotal" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "pricing_discount_rules"
  ADD CONSTRAINT "pricing_discount_rules_minimumActivities_check"
  CHECK ("minimumActivities" IS NULL OR "minimumActivities" >= 1);
