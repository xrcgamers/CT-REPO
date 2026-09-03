# Caretake Staff Auth + Permissions V2

Copy this folder to:

```text
src/modules/staff-auth/
```

Apply `APP_MODULE_PATCH.md` and `ENVIRONMENT.md`.

No Prisma migration is required.

Run:

```bash
npm install nodemailer
npm install -D @types/nodemailer
npx prisma generate
npm run build
```

If your existing auth request object uses `userId` instead of `id`, normalize the
JwtStrategy to return `{ id, role, sessionId }` before using staff guards.
