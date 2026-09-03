# Commission setup

Finance V2 intentionally does not invent a commission percentage.

Before CT payment confirmation is used, your ACTIVE PricingPolicy must have:

```prisma
commissionPercent Decimal?
```

set to the business-approved percentage.

For example, if the approved commission is 10%, update the active development policy to 10.00.

Do not hard-code the percentage in FinanceService.

Current MVP commission due date is 7 days after the CT confirms receipt.
This is isolated in:

```ts
finance.constants.ts
```

so the policy can later move to SystemConfig/Admin settings.
