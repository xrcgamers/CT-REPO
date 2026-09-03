# ContractModule patch

Add:

```ts
import {
  ContractAmendmentService,
} from './contract-amendment.service';
import {
  ContractCompensationService,
} from './contract-compensation.service';
import {
  ContractLifecycleController,
} from './contract-lifecycle.controller';
```

Then add:

```ts
ContractLifecycleController,
```

to `controllers`.

Add:

```ts
ContractAmendmentService,
ContractCompensationService,
```

to `providers`.

Keep all existing Contract, Contract Operations, and Contract Automation
controllers/providers.
