# AppModule patch

Import:

```ts
import {
  CaretakerRegistrationModule,
} from './modules/caretaker-registration/caretaker-registration.module';
```

Add to `imports`:

```ts
CaretakerRegistrationModule,
```

No Prisma migration is required.
