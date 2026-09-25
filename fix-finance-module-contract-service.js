const fs = require('fs');
const path = require('path');

const file = path.join(
  process.cwd(),
  'backend',
  'src',
  'modules',
  'finance',
  'finance.module.ts',
);

if (!fs.existsSync(file)) {
  throw new Error(
    `Finance module not found: ${file}`,
  );
}

let source =
  fs.readFileSync(
    file,
    'utf8',
  );

const backup =
  `${file}.before-finance-module-contract-fix`;

if (!fs.existsSync(backup)) {
  fs.copyFileSync(
    file,
    backup,
  );
}

// ============================================================================
// ENSURE IMPORTS
// ============================================================================

if (
  !source.includes(
    "from './contract-finance.controller'",
  )
) {
  const anchor = `import {
  FinanceController,
} from './finance.controller';`;

  if (!source.includes(anchor)) {
    throw new Error(
      'FinanceController import anchor not found.',
    );
  }

  source =
    source.replace(
      anchor,
      `${anchor}

import {
  ContractFinanceController,
} from './contract-finance.controller';`,
    );
}

if (
  !source.includes(
    "from './contract-finance.service'",
  )
) {
  const anchor = `import {
  FinanceService,
} from './finance.service';`;

  if (!source.includes(anchor)) {
    throw new Error(
      'FinanceService import anchor not found.',
    );
  }

  source =
    source.replace(
      anchor,
      `${anchor}

import {
  ContractFinanceService,
} from './contract-finance.service';`,
    );
}

// ============================================================================
// HELPER TO MODIFY A SPECIFIC @Module ARRAY
// ============================================================================

function ensureArrayItem(
  text,
  property,
  item,
) {
  const regex =
    new RegExp(
      `${property}:\\s*\\[([\\s\\S]*?)\\]`,
    );

  const match =
    text.match(regex);

  if (!match) {
    throw new Error(
      `${property} array not found in FinanceModule.`,
    );
  }

  const current =
    match[1];

  const alreadyPresent =
    new RegExp(
      `\\b${item}\\b`,
    ).test(current);

  if (alreadyPresent) {
    return text;
  }

  const updated =
    current.trim()
      ? `${current.trimEnd()}
    ${item},
  `
      : `
    ${item},
  `;

  return text.replace(
    regex,
    `${property}: [${updated}]`,
  );
}

// ============================================================================
// REGISTER CONTROLLER AND PROVIDER
// ============================================================================

source =
  ensureArrayItem(
    source,
    'controllers',
    'ContractFinanceController',
  );

source =
  ensureArrayItem(
    source,
    'providers',
    'ContractFinanceService',
  );

// ============================================================================
// ContractFinanceService does NOT currently need to be exported.
// Keep FinanceModule surface minimal.
//
// Remove it from exports if our earlier patch added it.
// ============================================================================

source =
  source.replace(
    /exports:\s*\[([\s\S]*?)\]/,
    (
      full,
      body,
    ) => {
      const cleaned =
        body
          .split('\n')
          .filter(
            line =>
              !line.includes(
                'ContractFinanceService',
              ),
          )
          .join('\n');

      return `exports: [${cleaned}]`;
    },
  );

// ============================================================================
// VERIFY SPECIFIC MODULE ARRAYS
// ============================================================================

function arrayContains(
  text,
  property,
  item,
) {
  const regex =
    new RegExp(
      `${property}:\\s*\\[([\\s\\S]*?)\\]`,
    );

  const match =
    text.match(regex);

  return Boolean(
    match &&
    new RegExp(
      `\\b${item}\\b`,
    ).test(
      match[1],
    ),
  );
}

if (
  !arrayContains(
    source,
    'controllers',
    'ContractFinanceController',
  )
) {
  throw new Error(
    'ContractFinanceController is not registered.',
  );
}

if (
  !arrayContains(
    source,
    'providers',
    'ContractFinanceService',
  )
) {
  throw new Error(
    'ContractFinanceService is not registered as a provider.',
  );
}

if (
  arrayContains(
    source,
    'exports',
    'ContractFinanceService',
  )
) {
  throw new Error(
    'ContractFinanceService should not remain exported.',
  );
}

fs.writeFileSync(
  file,
  source,
  'utf8',
);

console.log('');
console.log(
  'PASS FinanceModule contract finance registration fixed.',
);
console.log('');
console.log(
  '- ContractFinanceController registered',
);
console.log(
  '- ContractFinanceService registered as provider',
);
console.log(
  '- unnecessary ContractFinanceService export removed',
);
console.log(
  '- existing FinanceModule imports preserved',
);
console.log(
  '- PricingPolicy untouched',
);
console.log('');