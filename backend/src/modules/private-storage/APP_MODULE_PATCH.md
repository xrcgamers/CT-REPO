# AppModule patch

Import:

```ts
import {
  PrivateStorageModule,
} from './modules/private-storage/private-storage.module';
```

Add:

```ts
PrivateStorageModule,
```

to `AppModule.imports`.

No Prisma migration is required.
