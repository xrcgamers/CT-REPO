# Caretake Staff Web Operations V2

This package is a patch over `caretake-staff-web-v1`.

Copy/merge:

```text
components/operations/
app/bookings/[bookingId]/
app/live-operations/[sessionId]/
app/contracts/[contractId]/
app/caretakers/[caretakerId]/
app/safety/complaints/[complaintId]/
app/safety/incidents/[incidentId]/
```

Then append `OPERATIONS_CSS_PATCH.md` to `app/globals.css`.

Apply `ROUTE_LINK_PATCH.md`.

Run:

```bat
cd C:\Users\KAWEESA\Desktop\caretake-app\staff-web
npm run build
```

Actions implemented:

- restart matching
- manual CT assignment
- booking cancellation
- staff session start override
- staff session completion override
- contract cancellation
- contract termination
- complaint update
- incident update
- physical payment dispute resolution component
- commission intervention component
- CT suspension
- CT document visibility

All high-risk mutations send a reason and remain backend-audited.
