-- CreateEnum
CREATE TYPE "AgreementImportStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'COMPLETED_WITH_EXCEPTIONS', 'FAILED');

-- CreateEnum
CREATE TYPE "AgreementImportRowStatus" AS ENUM ('UPLOADED', 'MATCHED', 'UNMATCHED', 'INVALID', 'DUPLICATE', 'FAILED');

-- CreateTable
CREATE TABLE "AgreementImportBatch" (
    "id" TEXT NOT NULL,
    "status" "AgreementImportStatus" NOT NULL DEFAULT 'PROCESSING',
    "totalFiles" INTEGER NOT NULL DEFAULT 0,
    "matchedFiles" INTEGER NOT NULL DEFAULT 0,
    "unmatchedFiles" INTEGER NOT NULL DEFAULT 0,
    "invalidFiles" INTEGER NOT NULL DEFAULT 0,
    "duplicateFiles" INTEGER NOT NULL DEFAULT 0,
    "failedFiles" INTEGER NOT NULL DEFAULT 0,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AgreementImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementImportRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "interviewReference" TEXT,
    "originalFileName" TEXT NOT NULL,
    "storageKey" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "sha256Hash" TEXT,
    "status" "AgreementImportRowStatus" NOT NULL DEFAULT 'UPLOADED',
    "candidateId" TEXT,
    "agreementId" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgreementImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AgreementImportBatch_createdAt_idx" ON "AgreementImportBatch"("createdAt");

-- CreateIndex
CREATE INDEX "AgreementImportBatch_uploadedById_idx" ON "AgreementImportBatch"("uploadedById");

-- CreateIndex
CREATE INDEX "AgreementImportRow_batchId_idx" ON "AgreementImportRow"("batchId");

-- CreateIndex
CREATE INDEX "AgreementImportRow_interviewReference_idx" ON "AgreementImportRow"("interviewReference");

-- CreateIndex
CREATE INDEX "AgreementImportRow_candidateId_idx" ON "AgreementImportRow"("candidateId");

-- CreateIndex
CREATE INDEX "AgreementImportRow_status_idx" ON "AgreementImportRow"("status");

-- CreateIndex
CREATE INDEX "AgreementImportRow_sha256Hash_idx" ON "AgreementImportRow"("sha256Hash");

-- AddForeignKey
ALTER TABLE "AgreementImportRow" ADD CONSTRAINT "AgreementImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "AgreementImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementImportRow" ADD CONSTRAINT "AgreementImportRow_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "caretaker_candidates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
