-- CreateEnum
CREATE TYPE "TransportJourneyPurpose" AS ENUM ('MATCHING_QUOTE', 'OPERATIONAL_ROUTE');

-- AlterTable
ALTER TABLE "transport_journeys" ADD COLUMN     "billable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "purpose" "TransportJourneyPurpose" NOT NULL DEFAULT 'MATCHING_QUOTE';
