# Flutterwave Commission V2

Place this directory at:

```text
src/modules/finance/flutterwave/
```

Then follow:

1. `FINANCE_MODULE_PATCH.md`
2. `MAIN_TS_PATCH.md`
3. `ENVIRONMENT.md`

No Prisma migration is required because the current V2 schema already
contains PaymentTransaction, PaymentTransactionItem,
CommissionObligation and the required statuses.

Requires Node.js 18+ because FlutterwaveClient uses the built-in `fetch`.
