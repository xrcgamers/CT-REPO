# Install

Copy these files into:

```text
src/modules/contracts/
```

- contract-automation.constants.ts
- contract-automation.queue.service.ts
- contract-automation.processor.ts
- contract-automation.service.ts

Then replace:

```text
src/modules/contracts/contract.module.ts
```

with the contents of:

```text
CONTRACT_MODULE_REPLACEMENT.ts
```

Prerequisites already used by Caretake:
- `@nestjs/bullmq`
- `bullmq`
- Redis configuration via `BullModule.forRoot(...)`
- `CommunicationsModule`
- `ContractOperationsService`

No Prisma migration is required.

Run:

```bash
npx prisma generate
npm run build
```
