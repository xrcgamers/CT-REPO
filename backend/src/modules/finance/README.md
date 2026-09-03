# Caretake Contract Finance V2

Copy these into:

```text
src/modules/finance/
```

- contract-finance.constants.ts
- contract-finance.controller.ts
- contract-finance.service.ts
- dto/declare-contract-payment.dto.ts
- dto/confirm-contract-payment.dto.ts

Then apply `FINANCE_MODULE_PATCH.md`.

No Prisma migration is required.

Run:

```bash
npx prisma generate
npm run build
```
