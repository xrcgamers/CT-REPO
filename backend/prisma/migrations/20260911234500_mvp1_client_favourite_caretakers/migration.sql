-- MVP1 retention: persistent Client -> Caretaker favourites.
-- A Client can favourite a Caretaker only after completed care;
-- that business rule is enforced by the API service.

CREATE TABLE "client_favourite_caretakers" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "caretakerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "client_favourite_caretakers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "client_favourite_caretakers_clientId_caretakerId_key"
ON "client_favourite_caretakers"("clientId", "caretakerId");

CREATE INDEX "client_favourite_caretakers_clientId_createdAt_idx"
ON "client_favourite_caretakers"("clientId", "createdAt");

CREATE INDEX "client_favourite_caretakers_caretakerId_idx"
ON "client_favourite_caretakers"("caretakerId");

ALTER TABLE "client_favourite_caretakers"
ADD CONSTRAINT "client_favourite_caretakers_clientId_fkey"
FOREIGN KEY ("clientId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "client_favourite_caretakers"
ADD CONSTRAINT "client_favourite_caretakers_caretakerId_fkey"
FOREIGN KEY ("caretakerId") REFERENCES "caretaker_profiles"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
