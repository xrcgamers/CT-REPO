# Backend detail endpoints required

The V1 staff operations backend currently exposes list endpoints. These detail
pages expect the following GET routes:

```text
GET /api/v1/staff/bookings/:bookingId
GET /api/v1/staff/live-operations/:sessionId
GET /api/v1/staff/contracts/:contractId
GET /api/v1/staff/caretakers/:caretakerId
GET /api/v1/staff/complaints/:complaintId
GET /api/v1/staff/incidents/:incidentId
```

`GET /staff/contracts/:contractId` already exists in Staff Contract Operations V2.

If one of the others is not yet exposed, add a thin controller action that calls
the existing Prisma/detail service query. Do not duplicate mutation logic in the
web app.
