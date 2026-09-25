-- CareTake MVP1: optional preferred caretaker for recurring contracts.
-- Preference does not bypass matching, availability, conflicts or caretaker acceptance.

ALTER TABLE "contracts"
ADD COLUMN "preferredCaretakerId" TEXT;

CREATE INDEX "contracts_preferredCaretakerId_idx"
ON "contracts"("preferredCaretakerId");

ALTER TABLE "contracts"
ADD CONSTRAINT "contracts_preferredCaretakerId_fkey"
FOREIGN KEY ("preferredCaretakerId")
REFERENCES "caretaker_profiles"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;
