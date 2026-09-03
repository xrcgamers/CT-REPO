# Caretake CT Registration + Activation V2

Copy this package to:

```text
src/modules/caretaker-registration/
```

Apply `APP_MODULE_PATCH.md`.

This module reuses the SMTP environment already added for staff MFA, so no new
package is required if `nodemailer` is already installed.

Run:

```bash
npx prisma generate
npm run build
```

No Prisma migration is required.

Expected staff flow:
1. Create candidate.
2. Record physical interview/assessments.
3. Reject, mark needs-review, or approve-register.
4. Approve one or more service types.
5. CT receives activation code.
6. CT uses `/auth/caretaker/activate` to choose a password.
7. CT can then use normal caretaker login.

Important implementation assumption:
`JwtStrategy` request user should be normalized to `{ id, role, sessionId }`.
