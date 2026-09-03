# Caretake Staff Contract Operations V2

Copy to:

```text
src/modules/staff-contracts/
```

Apply `APP_MODULE_PATCH.md`.

Then:

```bash
npx prisma generate
npm run build
```

Endpoints:

```text
GET   /api/v1/staff/contracts/:contractId

POST  /api/v1/staff/contracts/:contractId/cancel
POST  /api/v1/staff/contracts/:contractId/terminate

PATCH /api/v1/staff/contracts/amendments/:amendmentId/decision
PATCH /api/v1/staff/contracts/compensations/:compensationId/decision

POST  /api/v1/staff/contracts/sessions/:contractSessionId/assign-relief
```

Rules:
- cancel/terminate are explicit actions, never arbitrary status PUTs
- every staff mutation requires/audits a reason
- pending amendments may be ACCEPTED or REJECTED
- requested compensation may be APPROVED or REJECTED
- approved compensation amount cannot exceed the requested amount
- relief assignment checks:
  - active CT account/profile
  - service approval
  - overlapping contract sessions
  - overlapping normal booking assignments
- relief sessions become CONFIRMED with `isReliefCaretaker = true`
