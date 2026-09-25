const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

const rel =
  'backend/src/modules/contracts/contract-operations.service.ts';

const file =
  path.join(root, rel);

function fail(message) {
  console.error(`\nBatch 10 aborted: ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(file)) {
  fail(`${rel} not found.`);
}

const original =
  fs.readFileSync(file, 'utf8');

let source = original;

/*
 * There are two primary-contract matching paths:
 *
 * 1. automatic matching
 * 2. operational/manual-trigger matching
 *
 * Both use findContractCandidates().
 *
 * Add the contract's preferred caretaker to both calls.
 */
const oldCall = `      excludeCaretakerIds:
        excludedCaretakerIds,
    });`;

const newCall = `      excludeCaretakerIds:
        excludedCaretakerIds,

      preferredCaretakerId:
        contract.preferredCaretakerId,
    });`;

if (
  !source.includes(
    `preferredCaretakerId:
        contract.preferredCaretakerId`,
  )
) {
  const count =
    source.split(oldCall).length - 1;

  if (count !== 2) {
    fail(
      `Expected exactly 2 primary candidate calls; found ${count}.`,
    );
  }

  source =
    source.split(oldCall).join(newCall);
}

/*
 * Extend only findContractCandidates input.
 *
 * Relief matching intentionally does NOT use the contract
 * preference because relief is a per-session replacement.
 */
const oldInput = `      excludeCaretakerIds:
        string[];
    },
  ) {
    const candidates =
      await this.prisma.caretakerProfile.findMany({`;

const newInput = `      excludeCaretakerIds:
        string[];

      preferredCaretakerId?:
        string | null;
    },
  ) {
    const candidates =
      await this.prisma.caretakerProfile.findMany({`;

if (
  !source.includes(
    `preferredCaretakerId?:
        string | null;`,
  )
) {
  const count =
    source.split(oldInput).length - 1;

  if (count !== 1) {
    fail(
      `Expected exactly one findContractCandidates input anchor; found ${count}.`,
    );
  }

  source =
    source.replace(
      oldInput,
      newInput,
    );
}

/*
 * Preferred caretaker is applied only AFTER:
 *
 * - active caretaker gate
 * - active user gate
 * - service eligibility
 * - previous-decline exclusion
 * - recurring availability-rule coverage
 * - every concrete occurrence conflict check
 *
 * Therefore preference cannot bypass eligibility.
 */
if (
  !source.includes(
    'const leftPreferred =',
  )
) {
  const oldSort = `    return eligible.sort(
      (
        left,
        right,
      ) =>
        right.score -
        left.score,
    );`;

  const newSort = `    return eligible.sort(
      (
        left,
        right,
      ) => {
        const leftPreferred =
          input.preferredCaretakerId ===
          left.id;

        const rightPreferred =
          input.preferredCaretakerId ===
          right.id;

        if (
          leftPreferred !==
          rightPreferred
        ) {
          return leftPreferred
            ? -1
            : 1;
        }

        return (
          right.score -
          left.score
        );
      },
    );`;

  const count =
    source.split(oldSort).length - 1;

  if (count !== 1) {
    fail(
      `Expected exactly one primary candidate score sort; found ${count}.`,
    );
  }

  source =
    source.replace(
      oldSort,
      newSort,
    );
}

/*
 * Acceptance checks before writing.
 */
const required = [
  `preferredCaretakerId:
        contract.preferredCaretakerId`,

  `preferredCaretakerId?:
        string | null;`,

  'const leftPreferred =',
  'const rightPreferred =',
  'input.preferredCaretakerId ===',
  'coversSchedule',
  'this.caretakerSchedule.hasConflict(',
  'excludeCaretakerIds:',
  'right.score -',
  'left.score',
];

for (const token of required) {
  if (!source.includes(token)) {
    fail(
      `Required matcher behavior missing: ${token}`,
    );
  }
}

const passedPreferenceCount =
  source.split(
    `preferredCaretakerId:
        contract.preferredCaretakerId`,
  ).length - 1;

if (passedPreferenceCount !== 2) {
  fail(
    `Expected preference passed to exactly 2 primary matching paths; found ${passedPreferenceCount}.`,
  );
}

const inputCount =
  source.split(
    `preferredCaretakerId?:
        string | null;`,
  ).length - 1;

if (inputCount !== 1) {
  fail(
    `Expected one preferredCaretakerId candidate input; found ${inputCount}.`,
  );
}

/*
 * Ensure relief matching was not changed.
 */
const reliefStart =
  source.indexOf(
    'async matchReliefCaretaker(',
  );

const primaryCandidates =
  source.indexOf(
    '// PRIMARY CONTRACT CANDIDATES',
  );

if (
  reliefStart < 0 ||
  primaryCandidates < 0 ||
  reliefStart >= primaryCandidates
) {
  fail(
    'Could not validate relief/primary matcher boundaries.',
  );
}

const reliefRegion =
  source.slice(
    reliefStart,
    primaryCandidates,
  );

if (
  reliefRegion.includes(
    'preferredCaretakerId:\n        contract.preferredCaretakerId',
  )
) {
  fail(
    'Preference was incorrectly introduced into relief matching.',
  );
}

if (source === original) {
  console.log('');
  console.log(
    'Batch 10 already applied; no changes required.',
  );
  console.log('');
  process.exit(0);
}

fs.writeFileSync(
  file,
  source,
  'utf8',
);

console.log('');
console.log('Batch 10 applied.');
console.log('');
console.log('Modified:');
console.log(
  '  - backend/src/modules/contracts/contract-operations.service.ts',
);
console.log('');
console.log('Behavior:');
console.log(
  '  - eligible preferred favourite is tried first',
);
console.log(
  '  - unavailable/ineligible preferred favourite is skipped normally',
);
console.log(
  '  - fallback caretaker ranking remains score-based',
);
console.log(
  '  - previous declines remain excluded',
);
console.log(
  '  - relief matching is unchanged',
);
console.log('');
console.log(
  'No Prisma schema, migration, database, mobile or Staff Web changes.',
);
console.log('');