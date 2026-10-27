<!-- CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1 -->
# Ordinary Booking Caretaker → CareTake Settlement Runbook

## MVP1 money flow

1. Client pays the assigned caretaker directly outside the app.
2. After care completion is confirmed, the caretaker confirms the exact
   actual-care amount received.
3. CareTake creates a commission obligation only for the commissionable
   care amount. Transport and CareTake-funded subsidy remain non-commissionable.
4. The caretaker's Earnings screen shows the outstanding CareTake fee.
5. "Pay CareTake Fees" creates one Flutterwave checkout for all currently
   payable one-off commission obligations in the same currency.
6. UGX checkout supports the provider methods configured by CareTake:
   card, MTN MoMo and Airtel Money.
7. A duplicate tap/revisit returns the existing in-flight transaction.
8. Flutterwave webhook moves the transaction to PENDING_VERIFICATION and
   enqueues server-side verification.
9. CareTake calls Flutterwave's transaction verification API and validates:
   provider reference, SUCCESSFUL status, currency and amount.
10. Only verified success credits each commission obligation and writes
    COMMISSION_PAYMENT ledger entries.
11. A verified terminal failed/cancelled provider transaction is marked FAILED
    and its PAYMENT_PENDING obligations are released back to DUE/OVERDUE.
12. Settlement status is recalculated from authoritative obligation rows.
13. The caretaker receives in-app/push notifications for fee due and verified
    payment success/failure.

## Manual E2E matrix

| Scenario | Expected |
| --- | --- |
| Full client cash payment confirmed | booking completes and commission DUE is created |
| Full direct MTN/Airtel payment confirmed by caretaker | same result; CareTake does not gateway the client payment |
| Transport/subsidy present | excluded from CareTake commission basis |
| Pay CareTake Fees | one checkout contains all payable one-off obligations |
| Double tap Pay | existing transaction/checkout returned; no duplicate claim |
| Leave and resume checkout | existing PENDING checkout is resumed |
| Flutterwave webhook arrives | local transaction becomes PENDING_VERIFICATION |
| Provider verifies SUCCESSFUL | transaction SUCCESSFUL, obligations PAID, ledger created |
| Provider verifies FAILED/CANCELLED | transaction FAILED, obligations released for retry |
| Duplicate webhook/job | successful transaction remains idempotent |
| Invalid reference/currency/amount | no commission settlement |
| Overdue threshold reached | matchingRestricted true |
| Fees settle below restriction condition | next settlement-status read returns matchingRestricted false |
| Missing account email | caretaker can enter receipt email in Earnings |
| Missing verified phone | backend blocks checkout with PAYMENT_PHONE_REQUIRED |

## Release checks

Run from backend:

```
npm test -- ordinary-booking-settlement.spec.ts --runInBand
npx tsc --noEmit --incremental false
npm run build
```

Run from mobile:

```
npx tsc --noEmit
```

Then perform one sandbox checkout each with card, MTN MoMo and Airtel Money.
Do not change ordinary client bookings into gateway-funded bookings.
