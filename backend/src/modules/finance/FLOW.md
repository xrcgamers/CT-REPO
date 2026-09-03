# Contract Monthly Settlement + Commission

## Client physical payment declaration

```text
POST /api/v1/mobile/finance/contracts/:contractId/billing-periods/:periodId/declare-payment
```

The client supplies the amount physically/off-app paid to the primary CT.

The backend:
- verifies contract ownership
- verifies a primary CT exists
- caps cumulative non-cancelled declarations at the billing period `amountDue`
- creates `PhysicalPaymentRecord` with `contractBillingPeriodId`
- does not create commission yet
- notifies the CT to confirm receipt

Partial settlement is supported by multiple PhysicalPaymentRecord rows.

## CT receipt confirmation

```text
POST /api/v1/mobile/finance/contracts/payments/:paymentId/confirm
```

The CT supplies the cumulative amount received for that payment declaration.

The backend:
- prevents confirming more than declared
- prevents reducing previously confirmed value
- computes only the newly confirmed delta
- updates ContractBillingPeriod.amountConfirmedReceived
- recalculates outstandingAmount
- creates CommissionObligation only for the new confirmed delta
- appends PHYSICAL_PAYMENT, CT_EARNING and COMMISSION_DUE ledger entries

The confirmation transaction uses SERIALIZABLE isolation.

## Commission rate

No commission percentage is invented.

The service requires an ACTIVE PricingPolicy with a non-null
`commissionPercent`. If none exists, receipt confirmation is rejected before
financial state changes.

The due grace period remains a temporary isolated 7-day constant until the
Admin/SystemConfig policy block replaces it.

## Flutterwave

Created CommissionObligation rows are normal obligations. Therefore the
existing Flutterwave aggregate commission checkout can pay both:

- individual-booking commission obligations
- contract-billing-period commission obligations

No Flutterwave-specific duplicate flow is needed.
