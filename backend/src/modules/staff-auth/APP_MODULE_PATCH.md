# AppModule patch

Import:

```ts
import { StaffAuthModule } from './modules/staff-auth/staff-auth.module';
```

Add `StaffAuthModule` to `imports`.

Keep your normal mobile `/auth/login` staff block. Manager/Admin should use only:

```text
POST /api/v1/auth/staff/login
POST /api/v1/auth/staff/verify-mfa
```
