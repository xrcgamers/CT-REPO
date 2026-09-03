# Caretake Staff Finance Interventions V2

Copy to:

```text
src/modules/staff-finance/
```

Apply `APP_MODULE_PATCH.md`.

Then run:

```bash
npx prisma generate
npm run build
```

Endpoints:

```text
PATCH /api/v1/staff/finance/physical-payments/:paymentId/resolve-dispute
PATCH /api/v1/staff/finance/commission-obligations/:obligationId/status
POST  /api/v1/staff/finance/ledger/adjustments
POST  /api/v1/staff/finance/transactions/:transactionId/verify
```

Rules:
- disputed physical payments may be resolved with a supported final status
- contract billing-period totals are recalculated after a dispute resolution
- paid commission cannot be rewritten
- commission may be marked DUE / OVERDUE / DISPUTED / WAIVED
- WAIVED creates an append-only ledger adjustment
- staff ledger actions append new ADJUSTMENT / REVERSAL / COMPENSATION /
  REFUND / CONTRACT_CREDIT rows only
- a ledger entry may be reversed once only
- successful Flutterwave transactions cannot be moved backward
- non-successful transactions may be flagged PENDING_VERIFICATION
- every mutation writes AuditLog
