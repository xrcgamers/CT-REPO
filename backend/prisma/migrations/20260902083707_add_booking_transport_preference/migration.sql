-- CreateEnum
CREATE TYPE "TransportPreference" AS ENUM ('BEST_AVAILABLE', 'LOWEST_COST', 'FASTEST_ARRIVAL');

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "transportPreference" "TransportPreference" NOT NULL DEFAULT 'BEST_AVAILABLE';
