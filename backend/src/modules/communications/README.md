# Caretake Communications V2

Install at:

```text
src/modules/communications/
```

Then apply `APP_MODULE_INTEGRATION.md`.

No Prisma migration is required; the V2 schema already has:
- Conversation
- Message
- Notification
- Device
- required enums

Run:

```bash
npx prisma generate
npm run build
```
