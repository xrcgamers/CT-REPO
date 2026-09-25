CREATE TYPE "CareCircleInvitationStatus" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'REVOKED',
  'EXPIRED'
);

CREATE TABLE "care_circle_memberships" (
  "id" TEXT NOT NULL,
  "careRecipientId" TEXT NOT NULL,
  "memberUserId" TEXT NOT NULL,
  "invitedByUserId" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "care_circle_memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "care_circle_invitations" (
  "id" TEXT NOT NULL,
  "careRecipientId" TEXT NOT NULL,
  "invitedByUserId" TEXT NOT NULL,
  "invitedUserId" TEXT,
  "inviteeEmail" TEXT,
  "inviteePhone" TEXT,
  "status" "CareCircleInvitationStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "declinedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "care_circle_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "care_circle_invitation_target_check"
    CHECK (
      "invitedUserId" IS NOT NULL
      OR "inviteeEmail" IS NOT NULL
      OR "inviteePhone" IS NOT NULL
    )
);

CREATE UNIQUE INDEX "care_circle_memberships_careRecipientId_memberUserId_key"
ON "care_circle_memberships"("careRecipientId", "memberUserId");

CREATE INDEX "care_circle_memberships_memberUserId_idx"
ON "care_circle_memberships"("memberUserId");

CREATE INDEX "care_circle_memberships_careRecipientId_idx"
ON "care_circle_memberships"("careRecipientId");

CREATE INDEX "care_circle_invitations_careRecipientId_idx"
ON "care_circle_invitations"("careRecipientId");

CREATE INDEX "care_circle_invitations_invitedUserId_status_idx"
ON "care_circle_invitations"("invitedUserId", "status");

CREATE INDEX "care_circle_invitations_inviteeEmail_status_idx"
ON "care_circle_invitations"("inviteeEmail", "status");

CREATE INDEX "care_circle_invitations_inviteePhone_status_idx"
ON "care_circle_invitations"("inviteePhone", "status");

ALTER TABLE "care_circle_memberships"
ADD CONSTRAINT "care_circle_memberships_careRecipientId_fkey"
FOREIGN KEY ("careRecipientId") REFERENCES "care_recipients"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "care_circle_memberships"
ADD CONSTRAINT "care_circle_memberships_memberUserId_fkey"
FOREIGN KEY ("memberUserId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "care_circle_memberships"
ADD CONSTRAINT "care_circle_memberships_invitedByUserId_fkey"
FOREIGN KEY ("invitedByUserId") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "care_circle_invitations"
ADD CONSTRAINT "care_circle_invitations_careRecipientId_fkey"
FOREIGN KEY ("careRecipientId") REFERENCES "care_recipients"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "care_circle_invitations"
ADD CONSTRAINT "care_circle_invitations_invitedByUserId_fkey"
FOREIGN KEY ("invitedByUserId") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "care_circle_invitations"
ADD CONSTRAINT "care_circle_invitations_invitedUserId_fkey"
FOREIGN KEY ("invitedUserId") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
