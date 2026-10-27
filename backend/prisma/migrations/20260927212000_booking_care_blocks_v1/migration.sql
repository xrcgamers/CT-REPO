-- CareTake booking care-block foundation v1
-- ADDITIVE ONLY. Existing one-recipient Booking fields remain supported.

CREATE TYPE "BookingKind" AS ENUM ('SINGLE_SERVICE','COMBINED');
CREATE TYPE "BookingCustomAddonStatus" AS ENUM (
  'REQUESTED',
  'PENDING_REVIEW',
  'PRICED',
  'CLIENT_APPROVED',
  'CLIENT_DECLINED'
);

ALTER TABLE "bookings"
  ADD COLUMN "bookingKind" "BookingKind" NOT NULL DEFAULT 'SINGLE_SERVICE',
  ADD COLUMN "locationSnapshotJson" JSONB,
  ADD COLUMN "carePlanSnapshotJson" JSONB;

CREATE TABLE "booking_care_blocks" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "serviceDefinitionId" TEXT,
  "serviceDefinitionVersion" INTEGER,
  "pricingPolicyId" TEXT,
  "pricingPolicyVersion" INTEGER,
  "selectionSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "booking_care_blocks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "booking_care_blocks_bookingId_sortOrder_idx"
  ON "booking_care_blocks"("bookingId","sortOrder");
CREATE INDEX "booking_care_blocks_serviceType_idx"
  ON "booking_care_blocks"("serviceType");

ALTER TABLE "booking_care_blocks"
  ADD CONSTRAINT "booking_care_blocks_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "bookings"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "booking_recipient_selections" (
  "id" TEXT NOT NULL,
  "careBlockId" TEXT NOT NULL,
  "recipientId" TEXT,
  "recipientSnapshot" JSONB NOT NULL,
  "overrideSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "booking_recipient_selections_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "booking_recipient_selections_careBlockId_recipientId_key"
  ON "booking_recipient_selections"("careBlockId","recipientId");
CREATE INDEX "booking_recipient_selections_recipientId_idx"
  ON "booking_recipient_selections"("recipientId");

ALTER TABLE "booking_recipient_selections"
  ADD CONSTRAINT "booking_recipient_selections_careBlockId_fkey"
  FOREIGN KEY ("careBlockId") REFERENCES "booking_care_blocks"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "booking_recipient_selections"
  ADD CONSTRAINT "booking_recipient_selections_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "care_recipients"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "booking_care_items" (
  "id" TEXT NOT NULL,
  "careBlockId" TEXT NOT NULL,
  "recipientSelectionId" TEXT,
  "serviceItemCode" TEXT NOT NULL,
  "displayNameSnapshot" TEXT NOT NULL,
  "quantity" INTEGER,
  "optionCode" TEXT,
  "answersSnapshot" JSONB,
  "pricingSnapshot" JSONB,
  "shared" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "booking_care_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "booking_care_items_careBlockId_sortOrder_idx"
  ON "booking_care_items"("careBlockId","sortOrder");
CREATE INDEX "booking_care_items_recipientSelectionId_idx"
  ON "booking_care_items"("recipientSelectionId");
CREATE INDEX "booking_care_items_serviceItemCode_idx"
  ON "booking_care_items"("serviceItemCode");

ALTER TABLE "booking_care_items"
  ADD CONSTRAINT "booking_care_items_careBlockId_fkey"
  FOREIGN KEY ("careBlockId") REFERENCES "booking_care_blocks"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "booking_care_items"
  ADD CONSTRAINT "booking_care_items_recipientSelectionId_fkey"
  FOREIGN KEY ("recipientSelectionId") REFERENCES "booking_recipient_selections"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "booking_custom_addons" (
  "id" TEXT NOT NULL,
  "careBlockId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "status" "BookingCustomAddonStatus" NOT NULL DEFAULT 'REQUESTED',
  "quotedAmount" DECIMAL(12,2),
  "pricingSnapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "booking_custom_addons_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "booking_custom_addons_careBlockId_status_idx"
  ON "booking_custom_addons"("careBlockId","status");

ALTER TABLE "booking_custom_addons"
  ADD CONSTRAINT "booking_custom_addons_careBlockId_fkey"
  FOREIGN KEY ("careBlockId") REFERENCES "booking_care_blocks"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
