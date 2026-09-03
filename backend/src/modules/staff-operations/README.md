# Caretake Staff Operations V2

Copy to:

```text
src/modules/staff-operations/
```

Apply `APP_MODULE_PATCH.md`.

Then:

```bash
npx prisma generate
npm run build
```

Implemented staff-web backend surfaces:

```text
GET   /api/v1/staff/dashboard
GET   /api/v1/staff/users
GET   /api/v1/staff/clients/:userId
GET   /api/v1/staff/caretakers/:caretakerId

GET   /api/v1/staff/bookings
GET   /api/v1/staff/live-operations
GET   /api/v1/staff/matching
GET   /api/v1/staff/contracts
GET   /api/v1/staff/finance

GET   /api/v1/staff/complaints
PATCH /api/v1/staff/complaints/:complaintId

GET   /api/v1/staff/incidents
PATCH /api/v1/staff/incidents/:incidentId

POST  /api/v1/staff/caretakers/:caretakerId/suspend

GET   /api/v1/staff/audit-logs
```

Permission protected:
- Matching: MATCHING_MANAGE
- Contracts: CONTRACT_MANAGE
- Finance disputes: PAYMENT_DISPUTE_MANAGE
- Complaints: COMPLAINT_MANAGE
- Incidents: INCIDENT_REVIEW
- CT suspension: CT_SUSPEND
- Audit: AUDIT_VIEW

This block intentionally does NOT duplicate the complex matching/manual
assignment algorithm. Staff manual assignment/override should call into the
existing matching/session domain services in the next integration block, so
there is only one eligibility/conflict source of truth.
