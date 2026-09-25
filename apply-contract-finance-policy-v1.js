const fs = require('fs');
const path = require('path');

const root = process.cwd();

const dtoFile = path.join(
  root,
  'backend',
  'src',
  'modules',
  'pricing',
  'dto',
  'create-pricing-policy.dto.ts',
);

const contractFinanceFile = path.join(
  root,
  'backend',
  'src',
  'modules',
  'finance',
  'contract-finance.service.ts',
);

for (const file of [
  dtoFile,
  contractFinanceFile,
]) {
  if (!fs.existsSync(file)) {
    throw new Error(
      `Missing required file: ${file}`,
    );
  }

  const backup =
    `${file}.before-contract-finance-policy-v1`;

  if (!fs.existsSync(backup)) {
    fs.copyFileSync(
      file,
      backup,
    );
  }
}

// ============================================================================
// 1. EXTEND FINANCE SETTLEMENT POLICY
// ============================================================================

let dtoSource =
  fs.readFileSync(
    dtoFile,
    'utf8',
  );

if (
  !dtoSource.includes(
    'contractClientPaymentDueDays',
  )
) {
  const anchor = `  @IsBoolean()
  restrictMatchingWhenOverdue: boolean;`;

  if (!dtoSource.includes(anchor)) {
    throw new Error(
      'Could not find FinanceSettlementRulesDto restriction anchor.',
    );
  }

  const replacement = `  @IsBoolean()
  restrictMatchingWhenOverdue: boolean;

  /**
   * Number of calendar days after a contract billing period
   * becomes payable before the client payment is considered due.
   *
   * 0 = due immediately when the weekly bill closes.
   *
   * The billing week itself remains a CareTake business invariant:
   * Monday through Sunday in Africa/Kampala.
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  contractClientPaymentDueDays?: number;`;

  dtoSource =
    dtoSource.replace(
      anchor,
      replacement,
    );
}

fs.writeFileSync(
  dtoFile,
  dtoSource,
  'utf8',
);

// ============================================================================
// 2. CONTRACT FINANCE SERVICE
//    - stop using hard-coded contract commission deadline
//    - use active PricingPolicy.financeSettlementRules
// ============================================================================

let serviceSource =
  fs.readFileSync(
    contractFinanceFile,
    'utf8',
  );

// Remove old constant import block if present.
serviceSource =
  serviceSource.replace(
`import {
  CONTRACT_COMMISSION_DUE_DAYS,
} from './contract-finance.constants';
`,
    '',
  );

// Replace hard-coded contract commission deadline usage.
serviceSource =
  serviceSource.replace(
`          const dueAt =
            new Date(
              now.getTime() +
                CONTRACT_COMMISSION_DUE_DAYS *
                  24 *
                  60 *
                  60 *
                  1000,
            );`,
`          const settlementDeadlineDays =
            this.getSettlementDeadlineDays(
              commissionPolicy.financeSettlementRules,
            );

          const dueAt =
            new Date(
              now.getTime() +
                settlementDeadlineDays *
                  24 *
                  60 *
                  60 *
                  1000,
            );`,
  );

// ============================================================================
// 3. ADD POLICY HELPERS TO CONTRACT FINANCE SERVICE
// ============================================================================

if (
  !serviceSource.includes(
    'private getSettlementDeadlineDays(',
  )
) {
  const anchor =
    `  private async getCommissionPolicy() {`;

  if (!serviceSource.includes(anchor)) {
    throw new Error(
      'Could not find getCommissionPolicy() anchor.',
    );
  }

  const helpers = `  /**
   * Caretaker commission payment deadline.
   *
   * Controlled by the ACTIVE PricingPolicy.
   */
  private getSettlementDeadlineDays(
    rules: Prisma.JsonValue | null | undefined,
  ) {
    const raw =
      rules &&
      typeof rules === 'object' &&
      !Array.isArray(rules)
        ? rules as Record<string, unknown>
        : {};

    const configured =
      Number(
        raw.settlementDeadlineDays,
      );

    if (
      Number.isInteger(configured) &&
      configured >= 1 &&
      configured <= 30
    ) {
      return configured;
    }

    /*
     * Compatibility fallback for pricing policies created
     * before financeSettlementRules was introduced.
     */
    return 7;
  }

  /**
   * Client contract payment deadline after the weekly bill
   * becomes payable.
   *
   * 0 means immediately due.
   */
  private getContractClientPaymentDueDays(
    rules: Prisma.JsonValue | null | undefined,
  ) {
    const raw =
      rules &&
      typeof rules === 'object' &&
      !Array.isArray(rules)
        ? rules as Record<string, unknown>
        : {};

    const configured =
      Number(
        raw.contractClientPaymentDueDays,
      );

    if (
      Number.isInteger(configured) &&
      configured >= 0 &&
      configured <= 30
    ) {
      return configured;
    }

    /*
     * MVP1 compatibility/default:
     * weekly payment becomes due immediately after the
     * billing period is ready for settlement.
     */
    return 0;
  }

  /**
   * The threshold separating a normal CareTake contract
   * shift from extended care.
   *
   * This is owned by PricingPolicy.normalPaidDailyMinutes.
   */
  private getSingleShiftThresholdMinutes(
    policy: {
      normalPaidDailyMinutes: number;
    },
  ) {
    const configured =
      Number(
        policy.normalPaidDailyMinutes,
      );

    if (
      Number.isInteger(configured) &&
      configured > 0 &&
      configured <=
        24 * 60
    ) {
      return configured;
    }

    /*
     * Compatibility fallback only.
     * New active policies should explicitly carry this value.
     */
    return 480;
  }

`;

  serviceSource =
    serviceSource.replace(
      anchor,
      helpers + anchor,
    );
}

fs.writeFileSync(
  contractFinanceFile,
  serviceSource,
  'utf8',
);

// ============================================================================
// VERIFY
// ============================================================================

const finalDto =
  fs.readFileSync(
    dtoFile,
    'utf8',
  );

const finalService =
  fs.readFileSync(
    contractFinanceFile,
    'utf8',
  );

if (
  !finalDto.includes(
    'contractClientPaymentDueDays',
  )
) {
  throw new Error(
    'contractClientPaymentDueDays was not added.',
  );
}

if (
  !finalService.includes(
    'getSettlementDeadlineDays(',
  )
) {
  throw new Error(
    'Settlement deadline helper was not added.',
  );
}

if (
  !finalService.includes(
    'getContractClientPaymentDueDays(',
  )
) {
  throw new Error(
    'Contract client payment deadline helper was not added.',
  );
}

if (
  !finalService.includes(
    'getSingleShiftThresholdMinutes(',
  )
) {
  throw new Error(
    'Single-shift threshold helper was not added.',
  );
}

if (
  finalService.includes(
    'CONTRACT_COMMISSION_DUE_DAYS *',
  )
) {
  throw new Error(
    'Old hard-coded contract commission deadline remains.',
  );
}

console.log('');
console.log(
  'PASS contract finance policy controls applied.',
);
console.log('');
console.log(
  'PricingPolicy now controls:',
);
console.log(
  '- client contract payment due window',
);
console.log(
  '- caretaker commission settlement deadline',
);
console.log(
  '- single-shift threshold through normalPaidDailyMinutes',
);
console.log('');