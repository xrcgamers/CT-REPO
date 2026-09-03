# Caretake Staff Overrides V2

Copy to:

```text
src/modules/staff-overrides/
```

Apply:
- `MATCHING_MODULE_PATCH.md`
- `APP_MODULE_PATCH.md`

Then:

```bash
npx prisma generate
npm run build
```

Endpoints:

```text
POST /api/v1/staff/bookings/:bookingId/restart-matching
POST /api/v1/staff/bookings/:bookingId/manual-assign
POST /api/v1/staff/bookings/:bookingId/cancel

POST /api/v1/staff/sessions/:sessionId/start-override
POST /api/v1/staff/sessions/:sessionId/complete-override
```

Every override requires a reason and appends AuditLog.

Manual assignment:
- booking must still be SUBMITTED/MATCHING
- CT user + operational status must be active
- CT service approval must be active
- overlapping assignments rejected
- overlapping active reservations rejected
- existing active booking assignment rejected
- assignment type is MANUAL
- assignedByStaffId stored
- normal Session + activities are created
- outstanding offers/reservations are cancelled/released
- booking becomes CONFIRMED

Restart matching:
- clears active offers/reservations
- returns booking to SUBMITTED
- calls existing authoritative MatchingService.startMatching()

Staff session start:
- uses SessionStartMethod.STAFF_OVERRIDE
- booking becomes IN_PROGRESS
- CT becomes ON_JOB
- SessionEvent.STAFF_OVERRIDE + AuditLog

Staff session completion:
- uses SessionCompletionMethod.STAFF_OVERRIDE
- actualWorkedSeconds remains server calculated
- booking/assignment completed
- CT returned ACTIVE/AVAILABLE
- SessionEvent.STAFF_OVERRIDE + AuditLog
