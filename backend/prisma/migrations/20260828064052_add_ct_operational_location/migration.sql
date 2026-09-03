-- AlterTable
ALTER TABLE "caretaker_profiles" ADD COLUMN     "currentLatitude" DOUBLE PRECISION,
ADD COLUMN     "currentLocationAccuracy" DOUBLE PRECISION,
ADD COLUMN     "currentLocationAt" TIMESTAMP(3),
ADD COLUMN     "currentLongitude" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "caretaker_profiles_currentLocationAt_idx" ON "caretaker_profiles"("currentLocationAt");
