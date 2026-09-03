-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'AWAITING_CLIENT_CONFIRMATION';

-- DropForeignKey
ALTER TABLE "caretaker_reservations" DROP CONSTRAINT "caretaker_reservations_assignmentAttemptId_fkey";

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "quoteConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "quoteExpiresAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "caretaker_reservations" ALTER COLUMN "assignmentAttemptId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "pricing_snapshots" ADD COLUMN     "transportAmount" INTEGER NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE "caretaker_reservations" ADD CONSTRAINT "caretaker_reservations_assignmentAttemptId_fkey" FOREIGN KEY ("assignmentAttemptId") REFERENCES "assignment_attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
