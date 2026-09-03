# Caretake contract compile fixes

Replace these files:

```text
src/modules/contracts/contract-amendment.service.ts
src/modules/contracts/contract-compensation.service.ts
```

Then run:

```bash
npx prisma generate
npm run build
```

Fixes:
1. Prisma JSON inputs are explicitly typed as `Prisma.InputJsonValue`.
2. `serviceFailureReasons` is explicitly typed as `ContractFailureReason[]`.
