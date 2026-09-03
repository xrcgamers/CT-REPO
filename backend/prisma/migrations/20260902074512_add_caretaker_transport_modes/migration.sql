-- CreateEnum
CREATE TYPE "TransportMode" AS ENUM ('BODA', 'PUBLIC_TAXI', 'OWN_TRANSPORT');

-- CreateTable
CREATE TABLE "caretaker_transport_modes" (
    "id" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "mode" "TransportMode" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caretaker_transport_modes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "caretaker_transport_modes_mode_active_idx" ON "caretaker_transport_modes"("mode", "active");

-- CreateIndex
CREATE INDEX "caretaker_transport_modes_caretakerId_active_idx" ON "caretaker_transport_modes"("caretakerId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_transport_modes_caretakerId_mode_key" ON "caretaker_transport_modes"("caretakerId", "mode");

-- AddForeignKey
ALTER TABLE "caretaker_transport_modes" ADD CONSTRAINT "caretaker_transport_modes_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
