const fs = require('fs');
const path = require('path');

const root = process.cwd();

const moduleFile = path.join(
  root,
  'backend',
  'src',
  'modules',
  'finance',
  'finance.module.ts',
);

const financeServiceFile = path.join(
  root,
  'backend',
  'src',
  'modules',
  'finance',
  'finance.service.ts',
);

if (!fs.existsSync(moduleFile)) {
  throw new Error(
    `Missing finance module: ${moduleFile}`,
  );
}

if (!fs.existsSync(financeServiceFile)) {
  throw new Error(
    `Missing finance service: ${financeServiceFile}`,
  );
}

// ============================================================================
// BACKUPS
// ============================================================================

for (const file of [
  moduleFile,
  financeServiceFile,
]) {
  const backup =
    `${file}.before-contract-finance-routing-v1`;

  if (!fs.existsSync(backup)) {
    fs.copyFileSync(
      file,
      backup,
    );
  }
}

// ============================================================================
// 1. REGISTER CONTRACT FINANCE CONTROLLER + SERVICE
// ============================================================================

let moduleSource =
  fs.readFileSync(
    moduleFile,
    'utf8',
  );

if (
  !moduleSource.includes(
    "from './contract-finance.controller'",
  )
) {
  const anchor = `import {
  FinanceController,
} from './finance.controller';`;

  if (!moduleSource.includes(anchor)) {
    throw new Error(
      'Could not find FinanceController import anchor.',
    );
  }

  moduleSource =
    moduleSource.replace(
      anchor,
      `${anchor}

import {
  ContractFinanceController,
} from './contract-finance.controller';`,
    );
}

if (
  !moduleSource.includes(
    "from './contract-finance.service'",
  )
) {
  const anchor = `import {
  FinanceService,
} from './finance.service';`;

  if (!moduleSource.includes(anchor)) {
    throw new Error(
      'Could not find FinanceService import anchor.',
    );
  }

  moduleSource =
    moduleSource.replace(
      anchor,
      `${anchor}

import {
  ContractFinanceService,
} from './contract-finance.service';`,
    );
}

if (
  !moduleSource.includes(
    'ContractFinanceController,',
  )
) {
  moduleSource =
    moduleSource.replace(
      `controllers: [
    FinanceController,
  ],`,
      `controllers: [
    FinanceController,
    ContractFinanceController,
  ],`,
    );
}

if (
  !moduleSource.includes(
    'ContractFinanceService,',
  )
) {
  moduleSource =
    moduleSource.replace(
      `providers: [
    FinanceService,
  ],`,
      `providers: [
    FinanceService,
    ContractFinanceService,
  ],`,
    );
}

if (
  !moduleSource.match(
    /exports:\s*\[[\s\S]*ContractFinanceService/,
  )
) {
  moduleSource =
    moduleSource.replace(
      `exports: [
    FinanceService,
  ],`,
      `exports: [
    FinanceService,
    ContractFinanceService,
  ],`,
    );
}

fs.writeFileSync(
  moduleFile,
  moduleSource,
  'utf8',
);

// ============================================================================
// 2. BLOCK ONE-OFF PAYMENT FLOW FOR CONTRACT SESSIONS
// ============================================================================

let financeSource =
  fs.readFileSync(
    financeServiceFile,
    'utf8',
  );

if (
  !financeSource.includes(
    'CONTRACT_SESSION_USES_WEEKLY_BILLING',
  )
) {
  const anchor = `    if (!session) throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'We could not find this care session.' });`;

  if (!financeSource.includes(anchor)) {
    throw new Error(
      'Could not find session lookup anchor in FinanceService.',
    );
  }

  const addition = `${anchor}

    /*
     * Contract care is settled through ContractBillingPeriod.
     *
     * Never create an individual per-session payment record for a
     * materialized contract occurrence.
     *
     * Care completion and contract payment settlement are separate:
     *
     *   ContractSession completes operationally
     *   -> weekly billing period closes
     *   -> client pays caretaker
     *   -> caretaker confirms weekly receipt
     */
    if (
      session.booking.contractSessionId ||
      session.booking.contractId
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SESSION_USES_WEEKLY_BILLING',

        message:
          'Contract care is paid through the weekly contract bill after the billing week concludes.',
      });
    }`;

  financeSource =
    financeSource.replace(
      anchor,
      addition,
    );
}

fs.writeFileSync(
  financeServiceFile,
  financeSource,
  'utf8',
);

// ============================================================================
// VERIFY
// ============================================================================

const finalModule =
  fs.readFileSync(
    moduleFile,
    'utf8',
  );

const finalFinance =
  fs.readFileSync(
    financeServiceFile,
    'utf8',
  );

if (
  !finalModule.includes(
    'ContractFinanceController',
  ) ||
  !finalModule.includes(
    'ContractFinanceService',
  )
) {
  throw new Error(
    'Contract finance module registration did not complete.',
  );
}

if (
  !finalFinance.includes(
    'CONTRACT_SESSION_USES_WEEKLY_BILLING',
  )
) {
  throw new Error(
    'Contract per-session payment guard was not installed.',
  );
}

console.log('');
console.log(
  'PASS contract finance routing cleanup applied.',
);
console.log('');
console.log(
  '1. ContractFinanceController registered',
);
console.log(
  '2. ContractFinanceService registered/exported',
);
console.log(
  '3. Contract sessions blocked from one-off payment flow',
);
console.log('');