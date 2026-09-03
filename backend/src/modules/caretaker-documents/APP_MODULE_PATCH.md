# AppModule patch

Import:

```ts
import {
  CaretakerDocumentModule,
} from './modules/caretaker-documents/caretaker-document.module';
```

Add to `imports`:

```ts
CaretakerDocumentModule,
```

This assumes your root application already configures BullMQ/Redis, which is
also used by matching/session/contract automation.

No Prisma migration is required.
