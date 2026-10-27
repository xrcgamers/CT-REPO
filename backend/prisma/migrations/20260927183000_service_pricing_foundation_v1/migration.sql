-- CareTake service/pricing foundation v1
-- ADDITIVE ONLY. No existing tables/columns are dropped.

CREATE TYPE "ServiceDefinitionStatus" AS ENUM ('DRAFT','ACTIVE','RETIRED');
CREATE TYPE "ServiceRecipientMode" AS ENUM ('NONE','SINGLE','MULTIPLE');
CREATE TYPE "ServiceDurationMode" AS ENUM ('CLIENT_CHOOSES','CALCULATED_FROM_WORKLOAD');
CREATE TYPE "ServiceItemKind" AS ENUM ('ACTIVITY','TASK','SUPPORT_NEED');
CREATE TYPE "ServiceRecipientScope" AS ENUM ('SHARED','PER_RECIPIENT','EITHER');
CREATE TYPE "ServiceQuantityMode" AS ENUM ('NONE','NUMBER','BAND','OPTION');
CREATE TYPE "ServiceQuestionAnswerType" AS ENUM ('TEXT','INTEGER','BOOLEAN','SINGLE_CHOICE','MULTI_CHOICE');
CREATE TYPE "PricingFactorType" AS ENUM ('ACTIVITY','TASK','RECIPIENT','SUPPORT','SCHEDULE','SUPPLY','ADDON');
CREATE TYPE "ServicePricingMethod" AS ENUM ('INCLUDED','FIXED','PER_UNIT','PER_RECIPIENT','PER_HOUR','PER_OCCURRENCE','PERCENT');
CREATE TYPE "ServiceDiscountType" AS ENUM ('PERCENT','FIXED');
CREATE TYPE "AdditionalRecipientPricingMode" AS ENUM ('NONE','FIXED','PERCENT');

ALTER TABLE "pricing_policies"
  ADD COLUMN "name" TEXT,
  ADD COLUMN "copiedFromPolicyId" TEXT,
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "publishedByStaffId" TEXT,
  ADD COLUMN "maximumCombinedDiscountPercent" DECIMAL(5,2);

ALTER TABLE "service_locations"
  ADD COLUMN "buildingName" TEXT,
  ADD COLUMN "apartmentNumber" TEXT,
  ADD COLUMN "landmark" TEXT,
  ADD COLUMN "accessInstructions" TEXT,
  ADD COLUMN "normalizedAddressKey" TEXT,
  ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "archivedAt" TIMESTAMP(3);

CREATE INDEX "service_locations_ownerId_normalizedAddressKey_idx"
  ON "service_locations"("ownerId","normalizedAddressKey");
CREATE INDEX "service_locations_ownerId_active_idx"
  ON "service_locations"("ownerId","active");

CREATE TABLE "service_definitions" (
  "id" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "ServiceDefinitionStatus" NOT NULL DEFAULT 'DRAFT',
  "displayName" TEXT NOT NULL,
  "shortDescription" TEXT,
  "clientIntroText" TEXT,
  "recipientMode" "ServiceRecipientMode" NOT NULL,
  "durationMode" "ServiceDurationMode" NOT NULL,
  "supportsRecurring" BOOLEAN NOT NULL DEFAULT true,
  "supportsCombinedCare" BOOLEAN NOT NULL DEFAULT true,
  "copiedFromId" TEXT,
  "publishedAt" TIMESTAMP(3),
  "createdByStaffId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "service_definitions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "service_definitions_serviceType_version_key"
  ON "service_definitions"("serviceType","version");
CREATE INDEX "service_definitions_serviceType_status_idx"
  ON "service_definitions"("serviceType","status");
CREATE INDEX "service_definitions_publishedAt_idx"
  ON "service_definitions"("publishedAt");

CREATE TABLE "service_categories" (
  "id" TEXT NOT NULL,
  "serviceDefinitionId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "description" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "service_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "service_categories_serviceDefinitionId_code_key"
  ON "service_categories"("serviceDefinitionId","code");
CREATE INDEX "service_categories_serviceDefinitionId_active_sortOrder_idx"
  ON "service_categories"("serviceDefinitionId","active","sortOrder");
ALTER TABLE "service_categories"
  ADD CONSTRAINT "service_categories_serviceDefinitionId_fkey"
  FOREIGN KEY ("serviceDefinitionId") REFERENCES "service_definitions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "service_items" (
  "id" TEXT NOT NULL,
  "serviceCategoryId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "description" TEXT,
  "itemKind" "ServiceItemKind" NOT NULL,
  "recipientScope" "ServiceRecipientScope" NOT NULL DEFAULT 'SHARED',
  "quantityMode" "ServiceQuantityMode" NOT NULL DEFAULT 'NONE',
  "minimumQuantity" INTEGER,
  "maximumQuantity" INTEGER,
  "allowsCustomAddon" BOOLEAN NOT NULL DEFAULT false,
  "requiresNotes" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "service_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "service_items_serviceCategoryId_code_key"
  ON "service_items"("serviceCategoryId","code");
CREATE INDEX "service_items_serviceCategoryId_active_sortOrder_idx"
  ON "service_items"("serviceCategoryId","active","sortOrder");
CREATE INDEX "service_items_code_idx" ON "service_items"("code");
ALTER TABLE "service_items"
  ADD CONSTRAINT "service_items_serviceCategoryId_fkey"
  FOREIGN KEY ("serviceCategoryId") REFERENCES "service_categories"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "service_item_questions" (
  "id" TEXT NOT NULL,
  "serviceItemId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "helpText" TEXT,
  "answerType" "ServiceQuestionAnswerType" NOT NULL,
  "required" BOOLEAN NOT NULL DEFAULT false,
  "minimumValue" INTEGER,
  "maximumValue" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "service_item_questions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "service_item_questions_serviceItemId_code_key"
  ON "service_item_questions"("serviceItemId","code");
CREATE INDEX "service_item_questions_serviceItemId_active_sortOrder_idx"
  ON "service_item_questions"("serviceItemId","active","sortOrder");
ALTER TABLE "service_item_questions"
  ADD CONSTRAINT "service_item_questions_serviceItemId_fkey"
  FOREIGN KEY ("serviceItemId") REFERENCES "service_items"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "service_question_options" (
  "id" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "service_question_options_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "service_question_options_questionId_code_key"
  ON "service_question_options"("questionId","code");
CREATE INDEX "service_question_options_questionId_active_sortOrder_idx"
  ON "service_question_options"("questionId","active","sortOrder");
ALTER TABLE "service_question_options"
  ADD CONSTRAINT "service_question_options_questionId_fkey"
  FOREIGN KEY ("questionId") REFERENCES "service_item_questions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "recipient_attribute_definitions" (
  "id" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "helpText" TEXT,
  "answerType" "ServiceQuestionAnswerType" NOT NULL,
  "required" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "recipient_attribute_definitions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "recipient_attribute_definitions_serviceType_code_key"
  ON "recipient_attribute_definitions"("serviceType","code");
CREATE INDEX "recipient_attribute_definitions_serviceType_active_sortOrder_idx"
  ON "recipient_attribute_definitions"("serviceType","active","sortOrder");

CREATE TABLE "care_recipient_attribute_values" (
  "id" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "definitionId" TEXT NOT NULL,
  "valueJson" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "care_recipient_attribute_values_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "care_recipient_attribute_values_recipientId_definitionId_key"
  ON "care_recipient_attribute_values"("recipientId","definitionId");
CREATE INDEX "care_recipient_attribute_values_recipientId_idx"
  ON "care_recipient_attribute_values"("recipientId");
CREATE INDEX "care_recipient_attribute_values_definitionId_idx"
  ON "care_recipient_attribute_values"("definitionId");
ALTER TABLE "care_recipient_attribute_values"
  ADD CONSTRAINT "care_recipient_attribute_values_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "care_recipients"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "care_recipient_attribute_values"
  ADD CONSTRAINT "care_recipient_attribute_values_definitionId_fkey"
  FOREIGN KEY ("definitionId") REFERENCES "recipient_attribute_definitions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "pricing_service_policies" (
  "id" TEXT NOT NULL,
  "pricingPolicyId" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "minimumDurationMinutes" INTEGER,
  "durationIncrementMinutes" INTEGER,
  "minimumActivities" INTEGER,
  "maximumActivities" INTEGER,
  "maximumChargeableActivities" INTEGER,
  "additionalRecipientMode" "AdditionalRecipientPricingMode" NOT NULL DEFAULT 'NONE',
  "additionalRecipientValue" DECIMAL(12,2),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pricing_service_policies_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "pricing_service_policies_pricingPolicyId_serviceType_key"
  ON "pricing_service_policies"("pricingPolicyId","serviceType");
CREATE INDEX "pricing_service_policies_serviceType_active_idx"
  ON "pricing_service_policies"("serviceType","active");
ALTER TABLE "pricing_service_policies"
  ADD CONSTRAINT "pricing_service_policies_pricingPolicyId_fkey"
  FOREIGN KEY ("pricingPolicyId") REFERENCES "pricing_policies"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "pricing_factors" (
  "id" TEXT NOT NULL,
  "pricingPolicyId" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "code" TEXT NOT NULL,
  "serviceItemCode" TEXT,
  "displayName" TEXT NOT NULL,
  "description" TEXT,
  "factorType" "PricingFactorType" NOT NULL,
  "pricingMethod" "ServicePricingMethod" NOT NULL,
  "amount" DECIMAL(12,2),
  "estimatedMinutes" INTEGER,
  "minimumQuantity" INTEGER,
  "maximumQuantity" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pricing_factors_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "pricing_factors_pricingPolicyId_serviceType_code_key"
  ON "pricing_factors"("pricingPolicyId","serviceType","code");
CREATE INDEX "pricing_factors_pricingPolicyId_serviceType_active_sortOrder_idx"
  ON "pricing_factors"("pricingPolicyId","serviceType","active","sortOrder");
CREATE INDEX "pricing_factors_serviceItemCode_idx" ON "pricing_factors"("serviceItemCode");
ALTER TABLE "pricing_factors"
  ADD CONSTRAINT "pricing_factors_pricingPolicyId_fkey"
  FOREIGN KEY ("pricingPolicyId") REFERENCES "pricing_policies"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "pricing_factor_options" (
  "id" TEXT NOT NULL,
  "pricingFactorId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "minimumQuantity" INTEGER,
  "maximumQuantity" INTEGER,
  "priceAdjustment" DECIMAL(12,2),
  "estimatedMinutes" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pricing_factor_options_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "pricing_factor_options_pricingFactorId_code_key"
  ON "pricing_factor_options"("pricingFactorId","code");
CREATE INDEX "pricing_factor_options_pricingFactorId_active_sortOrder_idx"
  ON "pricing_factor_options"("pricingFactorId","active","sortOrder");
ALTER TABLE "pricing_factor_options"
  ADD CONSTRAINT "pricing_factor_options_pricingFactorId_fkey"
  FOREIGN KEY ("pricingFactorId") REFERENCES "pricing_factors"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "pricing_discount_rules" (
  "id" TEXT NOT NULL,
  "pricingPolicyId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "discountType" "ServiceDiscountType" NOT NULL,
  "value" DECIMAL(12,2) NOT NULL,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "serviceTypes" JSONB,
  "weekdays" JSONB,
  "contractDurationCodes" JSONB,
  "pricingFactorCodes" JSONB,
  "firstBookingOnly" BOOLEAN NOT NULL DEFAULT false,
  "stackable" BOOLEAN NOT NULL DEFAULT false,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pricing_discount_rules_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pricing_discount_rules_pricingPolicyId_active_priority_idx"
  ON "pricing_discount_rules"("pricingPolicyId","active","priority");
CREATE INDEX "pricing_discount_rules_startsAt_endsAt_idx"
  ON "pricing_discount_rules"("startsAt","endsAt");
ALTER TABLE "pricing_discount_rules"
  ADD CONSTRAINT "pricing_discount_rules_pricingPolicyId_fkey"
  FOREIGN KEY ("pricingPolicyId") REFERENCES "pricing_policies"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "pricing_contract_durations" (
  "id" TEXT NOT NULL,
  "pricingPolicyId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "months" INTEGER NOT NULL,
  "discountType" "ServiceDiscountType",
  "discountValue" DECIMAL(12,2),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pricing_contract_durations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "pricing_contract_durations_pricingPolicyId_code_key"
  ON "pricing_contract_durations"("pricingPolicyId","code");
CREATE INDEX "pricing_contract_durations_pricingPolicyId_active_sortOrder_idx"
  ON "pricing_contract_durations"("pricingPolicyId","active","sortOrder");
ALTER TABLE "pricing_contract_durations"
  ADD CONSTRAINT "pricing_contract_durations_pricingPolicyId_fkey"
  FOREIGN KEY ("pricingPolicyId") REFERENCES "pricing_policies"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
