# FinanceModule patch

Update `src/modules/finance/finance.module.ts`.

Add:

```ts
import {
  FlutterwaveModule,
} from './flutterwave/flutterwave.module';
```

Then add it to `imports`:

```ts
@Module({
  imports: [
    FlutterwaveModule,
  ],
  controllers: [
    FinanceController,
  ],
  providers: [
    FinanceService,
  ],
  exports: [
    FinanceService,
  ],
})
export class FinanceModule {}
```
