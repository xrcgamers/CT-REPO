# Staff operational backend

```text
Staff Web
   |
   v
Staff MFA JWT
   |
   v
StaffPermissionsGuard
   |
   +--> Dashboard
   +--> Client / CT search
   +--> Booking queue
   +--> Live operations
   +--> Matching queue
   +--> Contract queue
   +--> Finance queue
   +--> Complaints
   +--> Incidents
   +--> Audit logs
```

High-risk writes always include a staff-supplied reason and append an AuditLog.

This package creates operational read models first. The following block will
wire authoritative staff actions into existing Booking/Matching/Session
services:
- manual CT assignment
- restart matching
- cancel booking override
- start/complete session staff override
- resolve payment disputes
