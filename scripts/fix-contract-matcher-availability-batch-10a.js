const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const file = path.join(
  root,
  'backend',
  'src',
  'modules',
  'contracts',
  'contract-operations.service.ts',
);

if (!fs.existsSync(file)) {
  throw new Error(`File not found: ${file}`);
}

const original = fs.readFileSync(file, 'utf8');
let next = original;

// -----------------------------------------------------------------------------
// Safety: verify we are editing the expected current implementation.
// -----------------------------------------------------------------------------

const requiredMarkers = [
  '// PRIMARY CONTRACT CANDIDATES',
  'private async findContractCandidates(',
  'include: {\n          availabilityRules:',
  'Willingness gate:',
  'const coversSchedule =',
  'this.caretakerSchedule.hasConflict(',
  'preferredCaretakerId?:',
  'input.preferredCaretakerId',
  '// SINGLE-DATE RELIEF CANDIDATES',
];

for (const marker of requiredMarkers) {
  if (!original.includes(marker)) {
    throw new Error(
      `Batch 10A aborted: expected source marker missing: ${marker}`,
    );
  }
}

// Preferred-caretaker prioritization must already exist.
// This batch must not accidentally remove it.
if (
  !/left\.id\s*===\s*input\.preferredCaretakerId/.test(original) ||
  !/right\.id\s*===\s*input\.preferredCaretakerId/.test(original)
) {
  throw new Error(
    'Batch 10A aborted: existing preferred-caretaker prioritization was not found.',
  );
}

// Restrict edits to the primary-contract candidate function area.
const primaryStart = next.indexOf('// PRIMARY CONTRACT CANDIDATES');
const reliefStart = next.indexOf('// SINGLE-DATE RELIEF CANDIDATES');

if (
  primaryStart < 0 ||
  reliefStart < 0 ||
  reliefStart <= primaryStart
) {
  throw new Error(
    'Batch 10A aborted: could not isolate primary contract candidate region.',
  );
}

let before = next.slice(0, primaryStart);
let primary = next.slice(primaryStart, reliefStart);
let after = next.slice(reliefStart);

// -----------------------------------------------------------------------------
// 1. Stop loading weekly availabilityRules for primary contract matching.
//    Keep workload counts used by scoring.
// -----------------------------------------------------------------------------

const includePattern =
  /include:\s*\{\s*availabilityRules:\s*\{\s*where:\s*\{\s*active:\s*true,\s*\},\s*\},\s*_count:/m;

if (!includePattern.test(primary)) {
  throw new Error(
    'Batch 10A aborted: primary availabilityRules include block was not found.',
  );
}

primary = primary.replace(
  includePattern,
  `include: {
          _count:`,
);

// -----------------------------------------------------------------------------
// 2. Remove obsolete weekly/time-window willingness gate.
//
// Availability is represented by operational/availability state plus actual
// schedule conflicts. Caretakers do not maintain recurring working-hour rules.
// -----------------------------------------------------------------------------

const willingnessPattern =
  /\s*\/\*\s*\n\s*\* Willingness gate:[\s\S]*?\*\/\s*\n\s*const coversSchedule =[\s\S]*?\n\s*if \(\s*\n\s*!coversSchedule\s*\n\s*\) \{\s*\n\s*continue;\s*\n\s*\}\s*/m;

if (!willingnessPattern.test(primary)) {
  throw new Error(
    'Batch 10A aborted: obsolete recurring availability gate was not found.',
  );
}

primary = primary.replace(
  willingnessPattern,
  `
      /*
       * Caretaker availability model:
       *
       * Caretakers do not maintain recurring working-hour windows.
       *
       * Candidate willingness is represented by the caretaker's
       * operational/availability state above. Actual availability
       * for this contract is determined by checking every concrete
       * contract occurrence against the shared schedule authority.
       */
`,
);

// Reassemble before validating.
next = before + primary + after;

// -----------------------------------------------------------------------------
// Validation before writing.
// -----------------------------------------------------------------------------

const newPrimaryStart = next.indexOf('// PRIMARY CONTRACT CANDIDATES');
const newReliefStart = next.indexOf('// SINGLE-DATE RELIEF CANDIDATES');
const newPrimary = next.slice(newPrimaryStart, newReliefStart);
const newRelief = next.slice(newReliefStart);

// Weekly rules must no longer participate in primary matching.
if (
  newPrimary.includes('availabilityRules') ||
  newPrimary.includes('coversSchedule') ||
  newPrimary.includes('timeWithinRule(')
) {
  throw new Error(
    'Batch 10A aborted: weekly availability logic remains in primary matching.',
  );
}

// Real occurrence conflict checks must remain.
if (
  !newPrimary.includes('this.caretakerSchedule.hasConflict(') ||
  !newPrimary.includes('this.expandContractOccurrences(')
) {
  throw new Error(
    'Batch 10A aborted: concrete contract conflict checks were lost.',
  );
}

// Existing eligibility gates must remain.
for (const marker of [
  'CaretakerStatus.ACTIVE',
  'AvailabilityStatus.AVAILABLE',
  'AvailabilityStatus.OFFLINE',
  'UserStatus.ACTIVE',
  'services:',
  'excludeCaretakerIds',
]) {
  if (!newPrimary.includes(marker)) {
    throw new Error(
      `Batch 10A aborted: required candidate gate missing after edit: ${marker}`,
    );
  }
}

// Preferred favourite must remain preference-first, not direct assignment.
if (
  !newPrimary.includes('preferredCaretakerId?:') ||
  !/left\.id\s*===\s*input\.preferredCaretakerId/.test(newPrimary) ||
  !/right\.id\s*===\s*input\.preferredCaretakerId/.test(newPrimary)
) {
  throw new Error(
    'Batch 10A aborted: preferred-caretaker prioritization was damaged.',
  );
}

// Relief matching must remain untouched.
const originalRelief = original.slice(
  original.indexOf('// SINGLE-DATE RELIEF CANDIDATES'),
);

if (newRelief !== originalRelief) {
  throw new Error(
    'Batch 10A aborted: relief matching or later code changed unexpectedly.',
  );
}

if (next === original) {
  console.log('Batch 10A already applied; no changes required.');
  process.exit(0);
}

// Exactly one source file should change.
fs.writeFileSync(file, next, 'utf8');

console.log('Batch 10A applied.');
console.log('');
console.log('Modified:');
console.log(
  '  backend/src/modules/contracts/contract-operations.service.ts',
);
console.log('');
console.log('Removed:');
console.log(
  '  - recurring availabilityRules requirement from primary contract matching',
);
console.log('');
console.log('Preserved:');
console.log('  - ACTIVE caretaker requirement');
console.log('  - active user requirement');
console.log('  - service eligibility');
console.log('  - AVAILABLE/OFFLINE contract candidate state');
console.log('  - previous-decline exclusion');
console.log('  - concrete occurrence conflict detection');
console.log('  - pre-assignment conflict recheck');
console.log('  - preferred/favourite caretaker prioritization');
console.log('  - relief matching');
console.log('  - caretaker acceptance conflict recheck');
console.log('');
console.log('No Prisma schema or database changes.');