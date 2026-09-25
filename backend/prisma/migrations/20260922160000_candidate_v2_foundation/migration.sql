-- Candidate v2 Phase 1 foundation
-- Additive compatibility migration. No legacy candidate columns or data are removed.

ALTER TYPE "CandidateStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "CandidateStatus" ADD VALUE IF NOT EXISTS 'IN_REVIEW';
ALTER TYPE "CandidateStatus" ADD VALUE IF NOT EXISTS 'READY_FOR_DECISION';
ALTER TYPE "CandidateStatus" ADD VALUE IF NOT EXISTS 'ACCEPTED';
ALTER TYPE "CandidateStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "CandidateStatus" ADD VALUE IF NOT EXISTS 'ACTIVATED';

ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'CT_OVERRIDE';

DO $$ BEGIN
  CREATE TYPE "CandidateReviewStatus" AS ENUM ('DRAFT','IN_REVIEW','READY_FOR_DECISION','ACCEPTED','REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CandidateRequirementScope" AS ENUM ('CORE','SERVICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CandidateRequirementStatus" AS ENUM ('PENDING','PASSED','FAILED','NOT_APPLICABLE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CandidateEligibilityStatus" AS ENUM ('ELIGIBLE','BLOCKED','OVERRIDDEN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "candidate_review_cycles" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "cycleNumber" INTEGER NOT NULL,
  "status" "CandidateReviewStatus" NOT NULL DEFAULT 'DRAFT',
  "openedById" TEXT NOT NULL,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "decisionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "candidate_review_cycles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "candidate_review_cycles_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "caretaker_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "candidate_review_cycles_candidateId_cycleNumber_key" ON "candidate_review_cycles"("candidateId","cycleNumber");
CREATE INDEX IF NOT EXISTS "candidate_review_cycles_candidateId_status_idx" ON "candidate_review_cycles"("candidateId","status");

CREATE TABLE IF NOT EXISTS "candidate_requirement_definitions" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "scope" "CandidateRequirementScope" NOT NULL,
  "nonOverridable" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "candidate_requirement_definitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "candidate_requirement_definitions_code_key" ON "candidate_requirement_definitions"("code");
CREATE INDEX IF NOT EXISTS "candidate_requirement_definitions_scope_active_sortOrder_idx" ON "candidate_requirement_definitions"("scope","active","sortOrder");

CREATE TABLE IF NOT EXISTS "candidate_requirement_assessments" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "reviewCycleId" TEXT NOT NULL,
  "requirementId" TEXT NOT NULL,
  "serviceType" "ServiceType",
  "status" "CandidateRequirementStatus" NOT NULL DEFAULT 'PENDING',
  "reference" TEXT,
  "notes" TEXT,
  "assessedById" TEXT,
  "assessedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "candidate_requirement_assessments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "candidate_requirement_assessments_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "caretaker_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "candidate_requirement_assessments_reviewCycleId_fkey" FOREIGN KEY ("reviewCycleId") REFERENCES "candidate_review_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "candidate_requirement_assessments_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "candidate_requirement_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "candidate_requirement_assessments_cycle_requirement_service_key" ON "candidate_requirement_assessments"("reviewCycleId","requirementId","serviceType");
CREATE INDEX IF NOT EXISTS "candidate_requirement_assessments_candidateId_idx" ON "candidate_requirement_assessments"("candidateId");
CREATE INDEX IF NOT EXISTS "candidate_requirement_assessments_reviewCycleId_status_idx" ON "candidate_requirement_assessments"("reviewCycleId","status");
CREATE INDEX IF NOT EXISTS "candidate_requirement_assessments_serviceType_status_idx" ON "candidate_requirement_assessments"("serviceType","status");

CREATE TABLE IF NOT EXISTS "candidate_eligibility_overrides" (
  "id" TEXT NOT NULL,
  "candidateId" TEXT NOT NULL,
  "reviewCycleId" TEXT NOT NULL,
  "serviceType" "ServiceType" NOT NULL,
  "requirementId" TEXT,
  "reason" TEXT NOT NULL,
  "grantedById" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "revokedById" TEXT,
  "revocationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "candidate_eligibility_overrides_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "candidate_eligibility_overrides_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "caretaker_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "candidate_eligibility_overrides_reviewCycleId_fkey" FOREIGN KEY ("reviewCycleId") REFERENCES "candidate_review_cycles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "candidate_eligibility_overrides_candidateId_serviceType_idx" ON "candidate_eligibility_overrides"("candidateId","serviceType");
CREATE INDEX IF NOT EXISTS "candidate_eligibility_overrides_reviewCycleId_idx" ON "candidate_eligibility_overrides"("reviewCycleId");
CREATE INDEX IF NOT EXISTS "candidate_eligibility_overrides_expiresAt_idx" ON "candidate_eligibility_overrides"("expiresAt");

-- Seed configurable MVP1 requirement definitions.
-- IDs are stable so environments converge on the same definitions.
INSERT INTO "candidate_requirement_definitions"
("id","code","label","description","scope","nonOverridable","active","sortOrder","createdAt","updatedAt")
VALUES
('ctreq_identity','IDENTITY_VERIFICATION','Identity verification','Candidate identity has been verified.','CORE',true,true,10,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_phone','PHONE_VERIFICATION','Phone/contact verification','Candidate contact details have been verified.','CORE',false,true,20,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_police','POLICE_VERIFICATION','Police verification','Required police verification has passed.','CORE',true,true,30,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_interview','INTERVIEW_ASSESSMENT','Interview / assessment','CareTake interview or assessment has passed.','CORE',false,true,40,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_agreement','CARETAKE_AGREEMENT','CareTake agreement','Required CareTake agreement has been completed.','CORE',true,true,50,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_references','REFERENCES','References','Candidate references have been checked where required.','CORE',false,true,60,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_education','EDUCATION','Education','Service-specific education requirement.','SERVICE',false,true,100,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_qualification','PROFESSIONAL_QUALIFICATION','Professional qualification','Service-specific professional qualification.','SERVICE',false,true,110,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('ctreq_experience','RELEVANT_EXPERIENCE','Relevant experience','Service-specific relevant experience.','SERVICE',false,true,120,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO UPDATE SET
  "label" = EXCLUDED."label",
  "description" = EXCLUDED."description",
  "scope" = EXCLUDED."scope",
  "nonOverridable" = EXCLUDED."nonOverridable",
  "active" = EXCLUDED."active",
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = CURRENT_TIMESTAMP;
