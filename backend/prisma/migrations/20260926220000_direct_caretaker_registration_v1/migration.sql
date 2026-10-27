CREATE TYPE "CaretakerSetupRequirement" AS ENUM ('PERSONAL_DETAILS','CONTACT_DETAILS','SERVICES','LANGUAGES','EXPERIENCE_BIO','EMERGENCY_CONTACT','PAYOUT_DESTINATION','PROFILE_PHOTO');
CREATE TABLE "caretaker_setup_approvals" (
"id" TEXT NOT NULL PRIMARY KEY,
"caretakerId" TEXT NOT NULL,
"requirement" "CaretakerSetupRequirement" NOT NULL,
"approved" BOOLEAN NOT NULL DEFAULT false,
"approvedById" TEXT,
"approvedAt" TIMESTAMP(3),
"notes" TEXT,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "caretaker_setup_approvals_caretakerId_requirement_key" ON "caretaker_setup_approvals"("caretakerId","requirement");
CREATE INDEX "caretaker_setup_approvals_caretakerId_approved_idx" ON "caretaker_setup_approvals"("caretakerId","approved");
ALTER TABLE "caretaker_setup_approvals" ADD CONSTRAINT "caretaker_setup_approvals_caretakerId_fkey" FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
