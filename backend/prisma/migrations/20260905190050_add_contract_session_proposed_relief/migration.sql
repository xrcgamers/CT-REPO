-- AlterTable
ALTER TABLE "contract_sessions" ADD COLUMN     "proposedReliefCaretakerId" TEXT;

-- CreateIndex
CREATE INDEX "contract_sessions_proposedReliefCaretakerId_idx" ON "contract_sessions"("proposedReliefCaretakerId");

-- AddForeignKey
ALTER TABLE "contract_sessions" ADD CONSTRAINT "contract_sessions_proposedReliefCaretakerId_fkey" FOREIGN KEY ("proposedReliefCaretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
