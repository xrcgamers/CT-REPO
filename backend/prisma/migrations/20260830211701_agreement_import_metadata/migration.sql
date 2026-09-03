/*
  Warnings:

  - Added the required column `agreementVersion` to the `AgreementImportBatch` table without a default value. This is not possible if the table is not empty.
  - Added the required column `signedAt` to the `AgreementImportBatch` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "AgreementImportBatch" ADD COLUMN     "agreementVersion" TEXT NOT NULL,
ADD COLUMN     "signedAt" TIMESTAMP(3) NOT NULL;
