-- CreateEnum
CREATE TYPE "TransportJourneyLocationBasis" AS ENUM ('GENERALIZED_CLIENT_LOCATION', 'EXACT_CLIENT_LOCATION');

-- CreateEnum
CREATE TYPE "TransportJourneyStatus" AS ENUM ('ESTIMATED', 'SELECTED', 'REPLACED');

-- CreateEnum
CREATE TYPE "TransportLegMode" AS ENUM ('WALK', 'BODA', 'PUBLIC_TAXI', 'OWN_TRANSPORT');

-- CreateEnum
CREATE TYPE "TaxiNodeType" AS ENUM ('PARK', 'STAGE', 'INTERCHANGE');

-- CreateTable
CREATE TABLE "transport_journeys" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "status" "TransportJourneyStatus" NOT NULL DEFAULT 'ESTIMATED',
    "locationBasis" "TransportJourneyLocationBasis" NOT NULL,
    "selectedAt" TIMESTAMP(3),
    "replacedAt" TIMESTAMP(3),
    "replacedByJourneyId" TEXT,
    "totalDistanceMeters" INTEGER NOT NULL,
    "totalDurationSeconds" INTEGER NOT NULL,
    "totalTransportAmount" INTEGER NOT NULL,
    "finalLegDistanceMeters" INTEGER NOT NULL,
    "transferCount" INTEGER NOT NULL DEFAULT 0,
    "routeProvider" TEXT,
    "pricingPolicyId" TEXT,
    "pricingPolicyVersion" INTEGER,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transport_journeys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transport_journey_legs" (
    "id" TEXT NOT NULL,
    "journeyId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "mode" "TransportLegMode" NOT NULL,
    "originLatitude" DOUBLE PRECISION NOT NULL,
    "originLongitude" DOUBLE PRECISION NOT NULL,
    "destinationLatitude" DOUBLE PRECISION NOT NULL,
    "destinationLongitude" DOUBLE PRECISION NOT NULL,
    "originTaxiNodeId" TEXT,
    "destinationTaxiNodeId" TEXT,
    "distanceMeters" INTEGER NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "routeProvider" TEXT,
    "calculationDetails" JSONB,

    CONSTRAINT "transport_journey_legs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxi_nodes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "district" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "type" "TaxiNodeType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "taxi_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxi_routes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "taxi_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "taxi_route_stops" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "taxiNodeId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,

    CONSTRAINT "taxi_route_stops_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transport_journeys_bookingId_caretakerId_idx" ON "transport_journeys"("bookingId", "caretakerId");

-- CreateIndex
CREATE INDEX "transport_journeys_bookingId_status_idx" ON "transport_journeys"("bookingId", "status");

-- CreateIndex
CREATE INDEX "transport_journey_legs_originTaxiNodeId_idx" ON "transport_journey_legs"("originTaxiNodeId");

-- CreateIndex
CREATE INDEX "transport_journey_legs_destinationTaxiNodeId_idx" ON "transport_journey_legs"("destinationTaxiNodeId");

-- CreateIndex
CREATE UNIQUE INDEX "transport_journey_legs_journeyId_sequence_key" ON "transport_journey_legs"("journeyId", "sequence");

-- CreateIndex
CREATE INDEX "taxi_nodes_active_idx" ON "taxi_nodes"("active");

-- CreateIndex
CREATE INDEX "taxi_nodes_district_idx" ON "taxi_nodes"("district");

-- CreateIndex
CREATE INDEX "taxi_routes_active_idx" ON "taxi_routes"("active");

-- CreateIndex
CREATE INDEX "taxi_route_stops_taxiNodeId_idx" ON "taxi_route_stops"("taxiNodeId");

-- CreateIndex
CREATE UNIQUE INDEX "taxi_route_stops_routeId_sequence_key" ON "taxi_route_stops"("routeId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "taxi_route_stops_routeId_taxiNodeId_key" ON "taxi_route_stops"("routeId", "taxiNodeId");

-- AddForeignKey
ALTER TABLE "transport_journeys" ADD CONSTRAINT "transport_journeys_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_journeys" ADD CONSTRAINT "transport_journeys_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_journey_legs" ADD CONSTRAINT "transport_journey_legs_journeyId_fkey" FOREIGN KEY ("journeyId") REFERENCES "transport_journeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_journey_legs" ADD CONSTRAINT "transport_journey_legs_originTaxiNodeId_fkey" FOREIGN KEY ("originTaxiNodeId") REFERENCES "taxi_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_journey_legs" ADD CONSTRAINT "transport_journey_legs_destinationTaxiNodeId_fkey" FOREIGN KEY ("destinationTaxiNodeId") REFERENCES "taxi_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taxi_route_stops" ADD CONSTRAINT "taxi_route_stops_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "taxi_routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "taxi_route_stops" ADD CONSTRAINT "taxi_route_stops_taxiNodeId_fkey" FOREIGN KEY ("taxiNodeId") REFERENCES "taxi_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
