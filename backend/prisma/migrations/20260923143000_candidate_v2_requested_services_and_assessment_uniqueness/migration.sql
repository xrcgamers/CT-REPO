-- Candidate v2: separate requested services from approved service eligibility
-- and enforce assessment uniqueness for both CORE and SERVICE requirements.
--
-- Additive/preservative migration:
-- - no legacy candidate/service eligibility data is removed;
-- - existing CandidateServiceEligibility remains unchanged;
-- - existing assessment rows are not automatically deleted or merged.

CREATE TABLE "candidate_requested_services" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "candidate_requested_services_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "candidate_requested_services_candidateId_fkey"
    FOREIGN KEY ("candidateId")
    REFERENCES "caretaker_candidates"("id")
    ON DELETE CASCADE
    ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "candidate_requested_services_candidateId_serviceType_key"
ON "candidate_requested_services"("candidateId", "serviceType");

CREATE INDEX "candidate_requested_services_candidateId_idx"
ON "candidate_requested_services"("candidateId");

CREATE INDEX "candidate_requested_services_serviceType_idx"
ON "candidate_requested_services"("serviceType");

-- Fail safely if historical CORE duplicates exist. PostgreSQL's ordinary
-- UNIQUE(reviewCycleId, requirementId, serviceType) permits multiple NULL
-- serviceType values, so we must detect them before adding the partial index.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "candidate_requirement_assessments"
    WHERE "serviceType" IS NULL
    GROUP BY "reviewCycleId", "requirementId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot add Candidate v2 CORE assessment uniqueness: duplicate CORE assessments exist. Inspect candidate_requirement_assessments before retrying.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "candidate_requirement_assessments_core_unique"
ON "candidate_requirement_assessments"("reviewCycleId", "requirementId")
WHERE "serviceType" IS NULL;

-- The original composite unique index already protects non-NULL serviceType
-- rows. This explicit partial index documents/enforces the v2 invariant
-- independently for service-scoped assessments.
CREATE UNIQUE INDEX IF NOT EXISTS "candidate_requirement_assessments_service_unique"
ON "candidate_requirement_assessments"("reviewCycleId", "requirementId", "serviceType")
WHERE "serviceType" IS NOT NULL;
