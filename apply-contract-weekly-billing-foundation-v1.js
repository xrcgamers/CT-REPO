const fs = require('fs');
const path = require('path');

const root = process.cwd();

const schemaFile = path.join(
  root,
  'backend',
  'prisma',
  'schema.prisma',
);

if (!fs.existsSync(schemaFile)) {
  throw new Error(
    `Prisma schema not found: ${schemaFile}`,
  );
}

let source =
  fs.readFileSync(
    schemaFile,
    'utf8',
  );

const backup =
  `${schemaFile}.before-contract-weekly-billing-foundation-v1`;

if (!fs.existsSync(backup)) {
  fs.copyFileSync(
    schemaFile,
    backup,
  );
}

// ============================================================================
// 1. BILLING PERIOD STATUS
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
      'Could not find CommissionStatus enum.',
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
// 2. CONTRACT SESSION -> BILLING ALLOCATIONS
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
      'Could not find ContractSession relation anchor.',
    );
  }

  source =
    source.replace(
      anchor,
      `  compensations ContractCompensation[]

  /*
   * Finance-side allocations generated from this operational
   * contract occurrence.
   *
   * The ContractSession remains the authoritative operational
   * session. Finance must never split the operational session
   * merely because billing boundaries are crossed.
   */
  billingAllocations ContractBillingAllocation[]

  @@unique([contractId, serviceDate])`,
    );
}

// ============================================================================
// 3. UPDATE CONTRACT BILLING PERIOD MODEL
// ============================================================================

source =
  source.replace(
    '// CONTRACT MONTHLY BILLING PERIOD',
    '// CONTRACT WEEKLY BILLING PERIOD',
  );

if (
  !source.includes(
    'status ContractBillingPeriodStatus',
  )
) {
  const anchor = `  periodStart DateTime
  periodEnd   DateTime

  baseAmount Int`;

  if (!source.includes(anchor)) {
    throw new Error(
      'Could not find ContractBillingPeriod field anchor.',
    );
  }

  source =
    source.replace(
      anchor,
      `  /*
   * CareTake billing week:
   * Monday -> Sunday, Africa/Kampala.
   *
   * First and final contract weeks may be partial.
   */
  periodStart DateTime
  periodEnd   DateTime

  status ContractBillingPeriodStatus @default(OPEN)

  /*
   * readyAt:
   * all operational care belonging to this period has reached
   * a terminal outcome and the amount due has been finalized.
   *
   * closedAt:
   * financial amount for this period has been frozen.
   */
  readyAt  DateTime?
  closedAt DateTime?

  baseAmount Int`,
    );
}

if (
  source.includes(
    '  dueAt DateTime\n',
  )
) {
  source =
    source.replace(
      '  dueAt DateTime\n',
      `  /*
   * Client payment deadline.
   *
   * Null while the period is still OPEN.
   * Calculated from the applicable PricingPolicy settlement rule
   * once the weekly bill becomes READY_FOR_PAYMENT.
   */
  dueAt DateTime?
`,
    );
}

if (
  !source.includes(
    'allocations            ContractBillingAllocation[]',
  )
) {
  const anchor = `  physicalPayments      PhysicalPaymentRecord[]
  commissionObligations CommissionObligation[]`;

  if (!source.includes(anchor)) {
    throw new Error(
      'Could not find ContractBillingPeriod relation anchor.',
    );
  }

  source =
    source.replace(
      anchor,
      `  physicalPayments      PhysicalPaymentRecord[]
  commissionObligations CommissionObligation[]
  allocations            ContractBillingAllocation[]`,
    );
}

if (
  !source.includes(
    '@@unique([contractId, periodStart])',
  )
) {
  const anchor =
    `  @@unique([contractId, periodNumber])
  @@index([contractId])`;

  if (!source.includes(anchor)) {
    throw new Error(
      'Could not find ContractBillingPeriod indexes.',
    );
  }

  source =
    source.replace(
      anchor,
      `  @@unique([contractId, periodNumber])

  /*
   * Prevent duplicate generation of the same CareTake week.
   */
  @@unique([contractId, periodStart])

  @@index([contractId])
  @@index([status])`,
    );
}

// ============================================================================
// 4. BILLING ALLOCATION MODEL
// ============================================================================

if (
  !source.includes(
    'model ContractBillingAllocation {',
  )
) {
  const anchor =
    `// ============================================================
// CONTRACT SERVICE FAILURE COMPENSATION
// ============================================================`;

  if (!source.includes(anchor)) {
    throw new Error(
      'Could not find compensation-model anchor.',
    );
  }

  const model = `// ============================================================
// CONTRACT WEEKLY BILLING ALLOCATION
//
// Financial projection of one operational ContractSession.
//
// This is intentionally separate from ContractSession:
//
// ContractSession
//   = care operation / attendance / assignment.
//
// ContractBillingAllocation
//   = money attributed to a billing period.
//
// A sub-8-hour overnight session remains ONE shift. It therefore
// normally creates one allocation associated with the billing week
// containing the shift's Uganda-local start date.
//
// The model still supports multiple segments for extended care so
// future pricing rules can allocate care across billing boundaries
// without splitting the operational ContractSession.
// ============================================================

model ContractBillingAllocation {
  id String @id @default(cuid())

  contractBillingPeriodId String
  contractSessionId       String

  /*
   * Actual CT entitled to this allocation.
   *
   * Kept as an ID instead of assuming Contract.primaryCaretakerId
   * because relief care may be delivered by another caretaker.
   */
  caretakerId String?

  /*
   * Uganda calendar DATE KEY represented at UTC midnight.
   */
  serviceDate DateTime

  segmentStartAt DateTime
  segmentEndAt   DateTime

  allocatedMinutes Int

  /*
   * Amount before service-outcome deductions/adjustments.
   */
  plannedAmount Int

  /*
   * Final amount attributed to this allocation once the
   * operational outcome becomes financially chargeable.
   */
  chargeableAmount Int @default(0)

  chargeable Boolean @default(false)

  /*
   * Human/audit-safe machine reason such as:
   *
   * COMPLETED
   * CLIENT_CANCELLED
   * CT_NO_SHOW
   * CT_UNAVAILABLE_NO_RELIEF
   * CARETAKE_SERVICE_FAILURE
   *
   * The calculator owns the exact interpretation.
   */
  chargeReason String?

  /*
   * Snapshot of the operational status used when this allocation
   * was last calculated.
   */
  sessionStatus ContractSessionStatus

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  billingPeriod ContractBillingPeriod @relation(
    fields: [contractBillingPeriodId],
    references: [id],
    onDelete: Cascade
  )

  contractSession ContractSession @relation(
    fields: [contractSessionId],
    references: [id],
    onDelete: Cascade
  )

  @@unique([
    contractBillingPeriodId,
    contractSessionId,
    segmentStartAt
  ])

  @@index([contractBillingPeriodId])
  @@index([contractSessionId])
  @@index([caretakerId])
  @@index([serviceDate])

  @@map("contract_billing_allocations")
}

`;

  source =
    source.replace(
      anchor,
      model + anchor,
    );
}

// ============================================================================
// VERIFY
// ============================================================================

const required = [
  'enum ContractBillingPeriodStatus',
  'status ContractBillingPeriodStatus @default(OPEN)',
  'model ContractBillingAllocation {',
  'billingAllocations ContractBillingAllocation[]',
  'allocations            ContractBillingAllocation[]',
  '@@unique([contractId, periodStart])',
];

for (const value of required) {
  if (!source.includes(value)) {
    throw new Error(
      `Missing expected schema change: ${value}`,
    );
  }
}

fs.writeFileSync(
  schemaFile,
  source,
  'utf8',
);

console.log('');
console.log(
  'PASS contract weekly billing foundation applied.',
);
console.log('');
console.log(
  '- PricingPolicy unchanged',
);
console.log(
  '- ContractBillingPeriod made weekly-ready',
);
console.log(
  '- billing period lifecycle added',
);
console.log(
  '- dueAt is null until bill becomes payable',
);
console.log(
  '- per-session/per-caretaker allocations added',
);
console.log(
  '- relief caretaker earnings can now be represented correctly',
);
console.log('');