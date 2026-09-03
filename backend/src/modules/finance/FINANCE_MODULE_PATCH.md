# FinanceModule patch

Add these imports:

```ts
import {
  ContractFinanceController,
} from './contract-finance.controller';
import {
  ContractFinanceService,
} from './contract-finance.service';
import {
  CommunicationsModule,
} from '../communications/communications.module';
```

Then:

1. Add `CommunicationsModule` to `imports`.
2. Add `ContractFinanceController` to `controllers`.
3. Add `ContractFinanceService` to `providers`.
4. Optionally export `ContractFinanceService`.

Example shape:

```ts
@Module({
  imports: [
    CommunicationsModule,
    // keep your existing Flutterwave/BullMQ imports here
  ],
  controllers: [
    FinanceController,
    ContractFinanceController,
    // keep existing Flutterwave controllers
  ],
  providers: [
    FinanceService,
    ContractFinanceService,
    // keep existing providers
  ],
  exports: [
    FinanceService,
    ContractFinanceService,
  ],
})
export class FinanceModule {}
```

Do not remove your existing Flutterwave module/controller/provider registrations.
