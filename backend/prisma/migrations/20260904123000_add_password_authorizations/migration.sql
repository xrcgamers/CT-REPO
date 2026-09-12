CREATE TABLE "password_authorizations" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_authorizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "password_authorizations_tokenHash_key" ON "password_authorizations"("tokenHash");
CREATE INDEX "password_authorizations_userId_idx" ON "password_authorizations"("userId");
CREATE INDEX "password_authorizations_purpose_idx" ON "password_authorizations"("purpose");
CREATE INDEX "password_authorizations_expiresAt_idx" ON "password_authorizations"("expiresAt");

ALTER TABLE "password_authorizations"
ADD CONSTRAINT "password_authorizations_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
