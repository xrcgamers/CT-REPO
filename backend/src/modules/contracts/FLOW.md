# Contract Amendments + Compensation V2

## Recurring amendments

Client or primary CT can request a significant recurring change.

Supported amendment types:
- DAYS
- HOURS
- LOCATION
- PRIMARY_CARETAKER
- OTHER

The request stores:
- previousValues JSON
- proposedValues JSON
- effectiveFrom
- requester
- reason

The requester is automatically acknowledged.

The other party must call `acknowledge`.

Manager/Admin can approve only after both Client and primary CT acknowledge.

### Applying DAYS/HOURS/LOCATION
On approval:
- update the recurring contract configuration
- delete only future ContractSession rows with no Booking
- preserve materialized Bookings/Sessions
- regenerate the rolling calendar

### Applying PRIMARY_CARETAKER
On approval:
- update Contract.primaryCaretakerId
- update future unmaterialized ContractSessions
- preserve already-materialized operational assignments
- clear caretakerAcceptedAt so the new CT can be handled through the
  operational confirmation workflow

## Service failure compensation

Compensation can be requested only for:
- CT_UNAVAILABLE_NO_RELIEF
- CARETAKE_SERVICE_FAILURE
- CT_NO_SHOW

The affected ContractSession becomes SERVICE_FAILURE.

Compensation types:

### REPLACEMENT_SESSION
Staff approves a future replacement date.
A new ContractSession is created at no additional contract price.

### CONTRACT_CREDIT
Staff approves an amount.
It is applied to the earliest billing period with outstanding balance:
- creditAmount increases
- amountDue decreases
- outstandingAmount is recalculated
- CONTRACT_CREDIT ledger entry is appended

### CASH_REFUND
Manager/Admin can approve the amount.
Admin marks the refund PAID after the actual off-app/company refund occurs.
A REFUND ledger entry is then appended.

No automatic refund threshold was invented; the future Admin policy block can
introduce the "large/disputed refund" threshold.
