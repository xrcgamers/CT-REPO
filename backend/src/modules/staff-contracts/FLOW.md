# Contract staff operations

```text
Staff Web
   |
   +--> Contract detail
   |
   +--> Cancel / terminate
   |       |
   |       +--> Contract state
   |       +--> future session handling
   |       +--> AuditLog
   |
   +--> Amendment decision
   |       |
   |       +--> ACCEPTED / REJECTED
   |       +--> AuditLog
   |
   +--> Compensation decision
   |       |
   |       +--> APPROVED / REJECTED
   |       +--> finance application remains separate
   |
   +--> Relief assignment
           |
           +--> CT active
           +--> service approved
           +--> no overlap
           +--> ContractSession.CONFIRMED
           +--> AuditLog
```
