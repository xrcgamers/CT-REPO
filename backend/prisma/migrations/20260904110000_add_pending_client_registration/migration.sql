CREATE TABLE "pending_client_registrations" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pending_client_registrations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "pending_client_registrations_email_idx"
ON "pending_client_registrations"("email");

CREATE INDEX "pending_client_registrations_phone_idx"
ON "pending_client_registrations"("phone");

CREATE INDEX "pending_client_registrations_expiresAt_idx"
ON "pending_client_registrations"("expiresAt");

CREATE INDEX "pending_client_registrations_consumedAt_idx"
ON "pending_client_registrations"("consumedAt");
