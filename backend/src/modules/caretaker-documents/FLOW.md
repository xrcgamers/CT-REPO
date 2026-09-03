# CT document lifecycle

```text
Private object storage upload
       |
       v
Staff records CaretakerDocument metadata
       |
       v
PENDING
   |
   +--> REJECTED
   |
   v
Staff verifies
   |
   v
VERIFIED
   |
   +--> expires within 30 days
   |       |
   |       v
   |   DOCUMENT_EXPIRING notification
   |
   +--> expires
           |
           v
        EXPIRED
           |
           v
Recalculate affected CaretakerService eligibility
           |
           +--> unaffected service remains active
           |
           +--> affected service active=false
                       |
                       v
        no active services remaining?
                       |
                       v
        SUSPENDED_FROM_ASSIGNMENTS
```

Renewal:

```text
New document row uploaded
      ↓
Staff verifies it
      ↓
Eligibility recalculated
      ↓
affected service re-enabled
      ↓
if at least one service eligible:
CaretakerProfile ACTIVE again
```
