ALTER TABLE "bookings"
  ADD COLUMN "matchingCycleStartedAt" TIMESTAMP(3),
  ADD COLUMN "matchingCycleNumber" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "bookings_matchingCycleStartedAt_idx"
  ON "bookings"("matchingCycleStartedAt");
