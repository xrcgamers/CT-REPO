const fs = require('fs');
const path = require('path');

const root = process.cwd();

const schemaFile = path.join(
  root,
  'backend',
  'prisma',
  'schema.prisma',
);

const backupFile =
  `${schemaFile}.before-contract-weekly-billing-foundation-v1`;

if (!fs.existsSync(schemaFile)) {
  throw new Error(
    `Prisma schema not found: ${schemaFile}`,
  );
}

if (!fs.existsSync(backupFile)) {
  throw new Error(
    `Clean schema backup not found: ${backupFile}`,
  );
}

let source =
  fs.readFileSync(
    backupFile,
    'utf8',
  );

console.log(
  'Restoring clean schema backup...',
);

// ============================================================================
// 1. ADD BILLING PERIOD STATUS ENUM
// ============================================================================

if (
  !source.includes(
    'enum ContractBillingPeriodStatus',
  )
) {
  const anchor = `enum CommissionStatus {
  NOT_DUE
  DUE
  PAYMENT_PENDING
  PAID
  OVERDUE
  WAIVED
  DISPUTED
}`;

  if (!source.includes(anchor)) {
    throw new Error(
      'CommissionStatus enum anchor not found.',
    );
  }

  source =
    source.replace(
      anchor,
      `${anchor}

enum ContractBillingPeriodStatus {
  OPEN
  READY_FOR_PAYMENT
  PARTIALLY_PAID
  PAID
  VOID
}`,
    );
}

// ============================================================================
// 2. ADD CONTRACT SESSION RELATION
// ============================================================================

if (
  !source.includes(
    'billingAllocations ContractBillingAllocation[]',
  )
) {
  const anchor = `  compensations ContractCompensation[]

  @@unique([contractId, serviceDate])`;

  if (!source.includes(anchor)) {
    throw new Error(
      'ContractSession relation anchor not found.',
    );
  }

  source =
    source.replace(
      anchor,
      `  compensations ContractCompensation[]

  // Financial allocations generated from this operational occurrence.
  billingAllocations ContractBillingAllocation[]

  @@unique([contractId, serviceDate])`,
    );
}

// ============================================================================
// 3. REPLACE CONTRACT BILLING PERIOD MODEL
// ============================================================================

const periodStart =
  source.indexOf(
    'model ContractBillingPeriod {',
  );

if (periodStart < 0) {
  throw new Error(
    'ContractBillingPeriod model not found.',
  );
}

const compensationSection =
  `// ============================================================
// CONTRACT SERVICE FAILURE COMPENSATION
// ============================================================`;

const periodEnd =
  source.indexOf(
    compensationSection,
    periodStart,
  );

if (periodEnd < 0) {
  throw new Error(
    'Could not find end of ContractBillingPeriod section.',
  );
}

const periodModel = `model ContractBillingPeriod {
  id String @id @default(cuid())

  contractId String

  periodNumber Int

  // Monday-Sunday CareTake billing week boundaries.
  periodStart DateTime
  periodEnd   DateTime

  status ContractBillingPeriodStatus @default(OPEN)

  readyAt  DateTime?
  closedAt DateTime?

  baseAmount Int

  creditAmount Int @default(0)

  amountDue Int

  amountConfirmedReceived Int @default(0)

  outstandingAmount Int

  // Null while OPEN.
  dueAt DateTime?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  contract Contract @relation(fields: [contractId], references: [id], onDelete: Cascade)

  physicalPayments      PhysicalPaymentRecord[]
  commissionObligations CommissionObligation[]
  allocations           ContractBillingAllocation[]

  @@unique([contractId, periodNumber])
  @@unique([contractId, periodStart])
  @@index([contractId])
  @@index([status])
  @@index([dueAt])
  @@map("contract_billing_periods")
}

`;

source =
  source.slice(
    0,
    periodStart,
  ) +
  periodModel +
  source.slice(
    periodEnd,
  );

// ============================================================================
// 4. ADD BILLING ALLOCATION MODEL
// ============================================================================

if (
  !source.includes(
    'model ContractBillingAllocation {',
  )
) {
  const allocationModel = `// ============================================================
// CONTRACT WEEKLY BILLING ALLOCATION
// ============================================================

model ContractBillingAllocation {
  id String @id @default(cuid())

  contractBillingPeriodId String
  contractSessionId       String

  // Actual caretaker financially entitled to this allocation.
  caretakerId String?

  serviceDate DateTime

  segmentStartAt DateTime
  segmentEndAt   DateTime

  allocatedMinutes Int

  plannedAmount Int

  chargeableAmount Int @default(0)

  chargeable Boolean @default(false)

  chargeReason String?

  sessionStatus ContractSessionStatus

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  billingPeriod ContractBillingPeriod @relation(fields: [contractBillingPeriodId], references: [id], onDelete: Cascade)

  contractSession ContractSession @relation(fields: [contractSessionId], references: [id], onDelete: Cascade)

  @@unique([contractBillingPeriodId, contractSessionId, segmentStartAt])
  @@index([contractBillingPeriodId])
  @@index([contractSessionId])
  @@index([caretakerId])
  @@index([serviceDate])
  @@map("contract_billing_allocations")
}

`;

  source =
    source.replace(
      compensationSection,
      allocationModel +
        compensationSection,
    );
}

// ============================================================================
// 5. VALIDATE EXPECTED CONTENT
// ============================================================================

const required = [
  'enum ContractBillingPeriodStatus',
  'status ContractBillingPeriodStatus @default(OPEN)',
  'billingAllocations ContractBillingAllocation[]',
  'model ContractBillingAllocation {',
  'allocations           ContractBillingAllocation[]',
  '@@unique([contractId, periodStart])',
];

for (const value of required) {
  if (!source.includes(value)) {
    throw new Error(
      `Missing expected schema content: ${value}`,
    );
  }
}

// ============================================================================
// 6. WRITE SCHEMA
// ============================================================================

fs.writeFileSync(
  schemaFile,
  source,
  'utf8',
);

console.log('');
console.log(
  'PASS repaired weekly billing schema written.',
);
console.log('');
console.log(
  '- restored clean backup first',
);
console.log(
  '- PricingPolicy preserved',
);
console.log(
  '- valid Prisma // comments only',
);
console.log(
  '- single-line @relation syntax',
);
console.log(
  '- single-line @@unique syntax',
);
console.log('');