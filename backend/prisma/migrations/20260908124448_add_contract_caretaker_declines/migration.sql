-- CreateTable
CREATE TABLE "ContractCaretakerDecline" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "declinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractCaretakerDecline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContractCaretakerDecline_contractId_idx" ON "ContractCaretakerDecline"("contractId");

-- CreateIndex
CREATE INDEX "ContractCaretakerDecline_caretakerId_idx" ON "ContractCaretakerDecline"("caretakerId");

-- CreateIndex
CREATE UNIQUE INDEX "ContractCaretakerDecline_contractId_caretakerId_key" ON "ContractCaretakerDecline"("contractId", "caretakerId");

-- AddForeignKey
ALTER TABLE "ContractCaretakerDecline" ADD CONSTRAINT "ContractCaretakerDecline_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractCaretakerDecline" ADD CONSTRAINT "ContractCaretakerDecline_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
