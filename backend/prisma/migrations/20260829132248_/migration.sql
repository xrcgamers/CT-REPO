-- CreateTable
CREATE TABLE "candidate_service_eligibilities" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_service_eligibilities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "candidate_service_eligibilities_candidateId_idx" ON "candidate_service_eligibilities"("candidateId");

-- CreateIndex
CREATE INDEX "candidate_service_eligibilities_serviceType_idx" ON "candidate_service_eligibilities"("serviceType");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_service_eligibilities_candidateId_serviceType_key" ON "candidate_service_eligibilities"("candidateId", "serviceType");

-- AddForeignKey
ALTER TABLE "candidate_service_eligibilities" ADD CONSTRAINT "candidate_service_eligibilities_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "caretaker_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
