Caretake Mobile Test Seed V1

PURPOSE
Creates or refreshes one development Client and one development Caretaker
using real Prisma models so mobile booking/matching flows can be tested without
mock API responses.

SAFETY
- Refuses to run when NODE_ENV=production.
- Requires ALLOW_MOBILE_TEST_SEED=true.
- Reuses an existing ACTIVE ADMIN or MANAGER as registeredById/approvedById.
- Does NOT create a fake staff identity.
- Re-running is safe/idempotent for the test users and caretaker services.
- Re-running refreshes the Caretaker's currentLocationAt so nearby-caretaker
  queries do not reject the location as stale.

INSTALLATION
Copy:
  prisma\seed-mobile-test-users.ts

to:
  C:\Users\KAWEESA\Desktop\caretake-app\backend\prisma\seed-mobile-test-users.ts

RUN FROM WINDOWS CMD
  cd /d C:\Users\KAWEESA\Desktop\caretake-app\backend
  set NODE_ENV=development
  set ALLOW_MOBILE_TEST_SEED=true
  npx ts-node prisma\seed-mobile-test-users.ts

If ts-node is not installed:
  npm install -D ts-node
then run the same command again.

TEST ACCOUNTS
Client:
  email: client.test@caretake.local
  phone: +256700000101
  password: Caretake Test Client 2026!

Caretaker:
  email: caretaker.test@caretake.local
  phone: +256700000102
  password: Caretake Test Caretaker 2026!

Both are deliberately development-only credentials. Do not reuse them in
production.

IMPORTANT
The seed assumes the current Prisma relation field names previously supplied:
- CareRecipient.clientId
- ServiceLocation.userId
- deletedAt on CareRecipient/ServiceLocation

If Prisma reports a compile error on one of those exact relation fields, do not
change the schema. Share the error and adjust only this development seed to the
actual model names.
