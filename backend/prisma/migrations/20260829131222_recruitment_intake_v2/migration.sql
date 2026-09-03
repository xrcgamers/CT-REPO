/*
  Warnings:

  - The values [INTERVIEW_PENDING,INTERVIEWED,APPROVED,REJECTED] on the enum `CandidateStatus` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `approvedAt` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `approvedById` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `communicationAssessment` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `documentAssessment` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `experienceAssessment` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `professionalismAssessment` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `rejectedAt` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `rejectionReason` on the `caretaker_candidates` table. All the data in the column will be lost.
  - You are about to drop the column `safetyAssessment` on the `caretaker_candidates` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[interviewReference]` on the table `caretaker_candidates` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[importRowId]` on the table `caretaker_candidates` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[interviewReference]` on the table `caretaker_profiles` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `interviewReference` to the `caretaker_candidates` table without a default value. This is not possible if the table is not empty.
  - Made the column `interviewAt` on table `caretaker_candidates` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "CandidateIntakeSource" AS ENUM ('MANUAL', 'EXCEL_IMPORT');

-- CreateEnum
CREATE TYPE "RecruitmentImportStatus" AS ENUM ('UPLOADED', 'VALIDATING', 'NEEDS_REVIEW', 'READY', 'IMPORTING', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "RecruitmentImportRowStatus" AS ENUM ('PENDING', 'VALID', 'POSSIBLE_DUPLICATE', 'EXISTING_CANDIDATE', 'EXISTING_CARETAKER', 'INVALID', 'IMPORTED', 'FAILED');

-- CreateEnum
CREATE TYPE "CompanyAgreementStatus" AS ENUM ('MATCHED', 'VERIFIED', 'ACTIVE', 'SUPERSEDED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "DuplicateReviewStatus" AS ENUM ('NOT_CHECKED', 'CLEAR', 'POSSIBLE_DUPLICATE', 'CONFIRMED_DIFFERENT_PERSON', 'BLOCKED');

-- AlterEnum
BEGIN;

CREATE TYPE "CandidateStatus_new" AS ENUM (
    'ENTERED',
    'NEEDS_REVIEW',
    'READY_TO_REGISTER',
    'REGISTERED'
);

ALTER TABLE "caretaker_candidates"
ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "caretaker_candidates"
ALTER COLUMN "status" TYPE "CandidateStatus_new"
USING (
    CASE
        WHEN "status"::text = 'REGISTERED' THEN 'REGISTERED'
        WHEN "status"::text = 'NEEDS_REVIEW' THEN 'NEEDS_REVIEW'
        ELSE 'ENTERED'
    END
)::"CandidateStatus_new";

ALTER TYPE "CandidateStatus" RENAME TO "CandidateStatus_old";
ALTER TYPE "CandidateStatus_new" RENAME TO "CandidateStatus";
DROP TYPE "CandidateStatus_old";

ALTER TABLE "caretaker_candidates"
ALTER COLUMN "status" SET DEFAULT 'ENTERED';

COMMIT;

-- DropForeignKey
ALTER TABLE "caretaker_candidates" DROP CONSTRAINT "caretaker_candidates_approvedById_fkey";

-- AlterTable
ALTER TABLE "caretaker_candidates" DROP COLUMN "approvedAt",
DROP COLUMN "approvedById",
DROP COLUMN "communicationAssessment",
DROP COLUMN "documentAssessment",
DROP COLUMN "experienceAssessment",
DROP COLUMN "professionalismAssessment",
DROP COLUMN "rejectedAt",
DROP COLUMN "rejectionReason",
DROP COLUMN "safetyAssessment",
ADD COLUMN     "duplicateOfCandidateId" TEXT,
ADD COLUMN     "duplicateOfCaretakerId" TEXT,
ADD COLUMN     "duplicateReviewStatus" "DuplicateReviewStatus" NOT NULL DEFAULT 'NOT_CHECKED',
ADD COLUMN     "importBatchId" TEXT,
ADD COLUMN     "importRowId" TEXT,
ADD COLUMN     "intakeSource" "CandidateIntakeSource" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "interviewReference" TEXT,
ADD COLUMN     "interviewedByName" TEXT,
ADD COLUMN     "registeredAt" TIMESTAMP(3),
ADD COLUMN     "registeredById" TEXT,
ADD COLUMN     "registrationReadyAt" TIMESTAMP(3),
ALTER COLUMN "status" SET DEFAULT 'ENTERED';

-- AlterTable
ALTER TABLE "caretaker_profiles" ADD COLUMN     "interviewReference" TEXT;
-- Backfill legacy candidate recruitment data before enforcing V2 requirements.
UPDATE "caretaker_candidates"
SET "interviewReference" = 'LEGACY-' || UPPER(SUBSTRING("id" FROM 1 FOR 12))
WHERE "interviewReference" IS NULL;

UPDATE "caretaker_candidates"
SET "interviewAt" = COALESCE("createdAt", CURRENT_TIMESTAMP)
WHERE "interviewAt" IS NULL;

ALTER TABLE "caretaker_candidates"
ALTER COLUMN "interviewReference" SET NOT NULL;

ALTER TABLE "caretaker_candidates"
ALTER COLUMN "interviewAt" SET NOT NULL;

-- CreateTable
CREATE TABLE "recruitment_import_batches" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "storageKey" TEXT,
    "status" "RecruitmentImportStatus" NOT NULL DEFAULT 'UPLOADED',
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "validRows" INTEGER NOT NULL DEFAULT 0,
    "invalidRows" INTEGER NOT NULL DEFAULT 0,
    "duplicateRows" INTEGER NOT NULL DEFAULT 0,
    "importedRows" INTEGER NOT NULL DEFAULT 0,
    "failedRows" INTEGER NOT NULL DEFAULT 0,
    "uploadedById" TEXT NOT NULL,
    "validationStartedAt" TIMESTAMP(3),
    "validationCompletedAt" TIMESTAMP(3),
    "importStartedAt" TIMESTAMP(3),
    "importCompletedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recruitment_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recruitment_import_rows" (
    "id" TEXT NOT NULL,
    "importBatchId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "interviewReference" TEXT,
    "firstName" TEXT,
    "lastName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "rawData" JSONB NOT NULL,
    "status" "RecruitmentImportRowStatus" NOT NULL DEFAULT 'PENDING',
    "validationErrors" JSONB,
    "duplicateMatches" JSONB,
    "candidateId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recruitment_import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_agreements" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT,
    "caretakerId" TEXT,
    "interviewReference" TEXT NOT NULL,
    "agreementType" TEXT NOT NULL DEFAULT 'CARETAKER_AGREEMENT',
    "agreementVersion" TEXT NOT NULL,
    "status" "CompanyAgreementStatus" NOT NULL DEFAULT 'MATCHED',
    "signedAt" TIMESTAMP(3) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "documentHash" TEXT,
    "uploadedById" TEXT NOT NULL,
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "terminatedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "recruitment_import_batches_publicCode_key" ON "recruitment_import_batches"("publicCode");

-- CreateIndex
CREATE INDEX "recruitment_import_batches_status_idx" ON "recruitment_import_batches"("status");

-- CreateIndex
CREATE INDEX "recruitment_import_batches_uploadedById_idx" ON "recruitment_import_batches"("uploadedById");

-- CreateIndex
CREATE INDEX "recruitment_import_batches_createdAt_idx" ON "recruitment_import_batches"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "recruitment_import_rows_candidateId_key" ON "recruitment_import_rows"("candidateId");

-- CreateIndex
CREATE INDEX "recruitment_import_rows_importBatchId_status_idx" ON "recruitment_import_rows"("importBatchId", "status");

-- CreateIndex
CREATE INDEX "recruitment_import_rows_interviewReference_idx" ON "recruitment_import_rows"("interviewReference");

-- CreateIndex
CREATE INDEX "recruitment_import_rows_phone_idx" ON "recruitment_import_rows"("phone");

-- CreateIndex
CREATE INDEX "recruitment_import_rows_email_idx" ON "recruitment_import_rows"("email");

-- CreateIndex
CREATE UNIQUE INDEX "recruitment_import_rows_importBatchId_rowNumber_key" ON "recruitment_import_rows"("importBatchId", "rowNumber");

-- CreateIndex
CREATE INDEX "company_agreements_candidateId_idx" ON "company_agreements"("candidateId");

-- CreateIndex
CREATE INDEX "company_agreements_caretakerId_idx" ON "company_agreements"("caretakerId");

-- CreateIndex
CREATE INDEX "company_agreements_interviewReference_idx" ON "company_agreements"("interviewReference");

-- CreateIndex
CREATE INDEX "company_agreements_status_idx" ON "company_agreements"("status");

-- CreateIndex
CREATE INDEX "company_agreements_signedAt_idx" ON "company_agreements"("signedAt");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_candidates_interviewReference_key" ON "caretaker_candidates"("interviewReference");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_candidates_importRowId_key" ON "caretaker_candidates"("importRowId");

-- CreateIndex
CREATE INDEX "caretaker_candidates_email_idx" ON "caretaker_candidates"("email");

-- CreateIndex
CREATE INDEX "caretaker_candidates_interviewAt_idx" ON "caretaker_candidates"("interviewAt");

-- CreateIndex
CREATE INDEX "caretaker_candidates_intakeSource_idx" ON "caretaker_candidates"("intakeSource");

-- CreateIndex
CREATE INDEX "caretaker_candidates_importBatchId_idx" ON "caretaker_candidates"("importBatchId");

-- CreateIndex
CREATE INDEX "caretaker_candidates_duplicateReviewStatus_idx" ON "caretaker_candidates"("duplicateReviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "caretaker_profiles_interviewReference_key" ON "caretaker_profiles"("interviewReference");

-- AddForeignKey
ALTER TABLE "recruitment_import_rows" ADD CONSTRAINT "recruitment_import_rows_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "recruitment_import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_candidates" ADD CONSTRAINT "caretaker_candidates_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_candidates" ADD CONSTRAINT "caretaker_candidates_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "recruitment_import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caretaker_candidates" ADD CONSTRAINT "caretaker_candidates_importRowId_fkey" FOREIGN KEY ("importRowId") REFERENCES "recruitment_import_rows"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_agreements" ADD CONSTRAINT "company_agreements_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "caretaker_candidates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_agreements" ADD CONSTRAINT "company_agreements_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
