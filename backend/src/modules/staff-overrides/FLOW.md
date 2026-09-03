# Staff intervention flow

```text
Staff Web
   |
   v
MFA JWT
   |
   v
StaffPermissionsGuard
   |
   +--> restart matching
   |       |
   |       v
   |   MatchingService.startMatching()
   |
   +--> manual assignment
   |       |
   |       +--> CT/service/conflict recheck
   |       +--> MANUAL assignment
   |       +--> Session
   |       +--> CONFIRMED booking
   |
   +--> booking cancellation
   |
   +--> staff session start
   |
   +--> staff session completion
           |
           v
      SessionEvent + AuditLog
```

The staff dashboard never performs arbitrary status PUTs. It invokes explicit
domain actions with validations and reasons.
