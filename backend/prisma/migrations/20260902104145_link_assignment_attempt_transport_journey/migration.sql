/*
  Warnings:

  - A unique constraint covering the columns `[transportJourneyId]` on the table `assignment_attempts` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "assignment_attempts" ADD COLUMN     "transportJourneyId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "assignment_attempts_transportJourneyId_key" ON "assignment_attempts"("transportJourneyId");

-- AddForeignKey
ALTER TABLE "assignment_attempts" ADD CONSTRAINT "assignment_attempts_transportJourneyId_fkey" FOREIGN KEY ("transportJourneyId") REFERENCES "transport_journeys"("id") ON DELETE SET NULL ON UPDATE CASCADE;
