// CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1
// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
// CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
// CARETAKE_PAYOUT_CADENCE_PHASE_C_V1
// CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export type ContractBillingPeriodStatus =
  | 'OPEN'
  | 'READY_FOR_PAYMENT'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'VOID';

export interface ContractBillingPeriodPayment {
  id: string;
  publicCode: string;

  contractBillingPeriodId:
    string | null;

  currency: string;
  amount: number;

  provider: string;

  providerTransactionId?:
    string | null;

  providerReference?:
    string | null;

  status:
    | 'CREATED'
    | 'PENDING'
    | 'PENDING_VERIFICATION'
    | 'SUCCESSFUL'
    | 'FAILED'
    | 'CANCELLED';

  checkoutUrl?:
    string | null;

  initiatedAt:
    string;

  completedAt?:
    string | null;

  failedAt?:
    string | null;

  verifiedAt?:
    string | null;

  createdAt:
    string;

  updatedAt:
    string;
}

export interface ContractBillingAllocation {
  id: string;

  contractSessionId:
    string;

  caretakerId?:
    string | null;

  serviceDate:
    string;

  segmentStartAt:
    string;

  segmentEndAt:
    string;

  allocatedMinutes:
    number;

  plannedAmount:
    number;

  chargeableAmount:
    number;

  chargeable:
    boolean;

  chargeReason?:
    string | null;

  sessionStatus:
    string;
}

export interface ContractBillingPeriod {
  id: string;

  contractId:
    string;

  periodNumber:
    number;

  periodStart:
    string;

  periodEnd:
    string;

  baseAmount:
    number;

  creditAmount:
    number;

  amountDue:
    number;

  amountConfirmedReceived:
    number;

  outstandingAmount:
    number;

  dueAt?:
    string | null;

  readyAt?:
    string | null;

  closedAt?:
    string | null;

  status:
    ContractBillingPeriodStatus;

  allocations:
    ContractBillingAllocation[];

  clientPayments?:
    ContractBillingPeriodPayment[];
}

export interface ContractOvertimePayment {
  id: string;
  publicCode: string;

  contractId: string;
  overtimeChargeId?: string | null;

  clientId: string;

  currency: string;
  amount: number;

  provider: string;

  providerTransactionId?: string | null;
  providerReference?: string | null;

  status:
    | 'CREATED'
    | 'PENDING'
    | 'SUCCESSFUL'
    | 'FAILED'
    | 'CANCELLED'
    | 'PENDING_VERIFICATION';

  checkoutUrl?: string | null;

  initiatedAt: string;

  completedAt?: string | null;
  failedAt?: string | null;
  verifiedAt?: string | null;

  createdAt: string;
  updatedAt: string;
}


export interface PhysicalPayment {
  id: string;

  bookingId?: string | null;
  contractBillingPeriodId?: string | null;

  clientId: string;
  caretakerId: string;

  currency: string;

  expectedAmount: number;
  declaredAmount: number;
  confirmedReceivedAmount: number;

  status:
    | 'DECLARED_BY_CLIENT'
    | 'PARTIALLY_CONFIRMED'
    | 'CONFIRMED_RECEIVED'
    | 'DISPUTED'
    | 'CANCELLED';

  declaredByClientAt: string;

  caretakerConfirmedAt?:
    | string
    | null;

  notes?: string | null;
}

export async function confirmSessionPhysicalPaymentReceived(
  sessionId: string,
  receivedAmount: number,
  notes?: string,
) {
  return authenticatedRequest<{success:true;message:string;data:unknown}>(
    `/mobile/finance/sessions/${encodeURIComponent(sessionId)}/physical-payment/confirm-received`,
    {method:'POST',body:JSON.stringify({declaredAmount:receivedAmount,...(notes?.trim()?{notes:notes.trim()}: {})})},
  );
}

export async function listPhysicalPayments() {
  return authenticatedRequest<{
    success: true;
    data: PhysicalPayment[];
  }>(
    '/mobile/finance/physical-payments',
  );
}

export async function confirmPhysicalPayment(
  paymentId: string,
  confirmedReceivedAmount: number,
  notes?: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: unknown;
  }>(
    `/mobile/finance/physical-payments/${encodeURIComponent(
      paymentId,
    )}/confirm`,
    {
      method: 'POST',

      body: JSON.stringify({
        confirmedReceivedAmount,

        ...(notes?.trim()
          ? {
              notes:
                notes.trim(),
            }
          : {}),
      }),
    },
  );
}

export async function getSettlementStatus() {
  return authenticatedRequest<{
    success: true;
    data: {
      currency: string;
      outstandingAmount: number;
      overdueAmount: number;
      paymentPendingAmount: number;
      thresholdAmount: number;
      settlementDeadlineDays: number;
      gracePeriodDays: number;
      matchingRestricted: boolean;
    };
  }>('/mobile/finance/settlement-status');
}

export async function initiateContractOvertimePayment(
  overtimeChargeId: string,
  paymentEmail?: string,
) {
  const cleanId =
    overtimeChargeId?.trim();

  if (!cleanId) {
    throw new Error(
      'A valid overtime charge ID is required.',
    );
  }

  return authenticatedRequest<{
    success: true;
    idempotent?: boolean;
    message: string;

    data:
      ContractOvertimePayment;
  }>(
    `/mobile/finance/contracts/payments/overtime/${encodeURIComponent(cleanId)}/pay`,
    {
      method:
        'POST',

      body:
        JSON.stringify({
          ...(
            paymentEmail?.trim()
              ? {
                  paymentEmail:
                    paymentEmail.trim(),
                }
              : {}
          ),
        }),
    },
  );
}

export type CommissionPaymentStatus =
  | 'CREATED'
  | 'PENDING'
  | 'PENDING_VERIFICATION'
  | 'SUCCESSFUL'
  | 'FAILED'
  | 'CANCELLED';

export interface CommissionPaymentTransaction {
  id:
    string;

  publicCode:
    string;

  currency:
    string;

  amount:
    number;

  status:
    CommissionPaymentStatus;

  checkoutUrl?:
    string | null;

  initiatedAt:
    string;

  completedAt?:
    string | null;

  failedAt?:
    string | null;

  verifiedAt?:
    string | null;

  createdAt:
    string;

  updatedAt:
    string;
}

export async function listCommissionPayments() {
  return authenticatedRequest<{
    success:
      true;

    data:
      CommissionPaymentTransaction[];
  }>(
    '/mobile/finance/commission-payments',
  );
}

export async function initiateCommissionPayment(paymentEmail?: string) {
  return authenticatedRequest<{
    success: true;
    idempotent?: boolean;
    pendingVerification?: boolean;
    message: string;
    data: CommissionPaymentTransaction;
  }>('/mobile/finance/commission-payments', {
    method: 'POST',
    body: JSON.stringify({
      ...(paymentEmail?.trim() ? { paymentEmail: paymentEmail.trim() } : {}),
    }),
  });
}


export interface CaretakerEarningsJob {
  paymentId: string;
  bookingId?: string | null;
  bookingPublicCode?: string | null;
  serviceType?: string | null;
  scheduledStartAt?: string | null;
  completedAt?: string | null;
  actualWorkedSeconds?: number | null;
  currency: string;
  paymentStatus: PhysicalPayment['status'];
  clientPaymentReceived: number;
  careEarnings: number;
  clientTransportReceived: number;
  transportSubsidy: number;
  transportAllowance: number;
  grossEarnings: number;
  caretakeFee: number;
  caretakeFeePaid: number;
  caretakeFeeOutstanding: number;
  netEarnings: number;
  feeStatus: 'SETTLED' | 'DUE' | 'OVERDUE';
  declaredAt: string;
  confirmedAt?: string | null;
}

export interface CaretakerEarningsData {
  currency: string;
  completedJobCount: number;
  totals: {
    grossEarnings: number;
    careEarnings: number;
    transportAllowance: number;
    caretakeFees: number;
    caretakeFeesPaid: number;
    caretakeFeesOutstanding: number;
    netEarnings: number;
  };
  jobs: CaretakerEarningsJob[];
}

export async function getCaretakerEarnings() {
  return authenticatedRequest<{
    success: true;
    data: CaretakerEarningsData;
  }>('/mobile/finance/earnings');
}



export async function listContractBillingPeriods(
  contractId: string,
) {
  const cleanId =
    contractId.trim();

  if (!cleanId) {
    throw new Error(
      'A valid contract ID is required.',
    );
  }

  return authenticatedRequest<{
    success: true;
    data:
      ContractBillingPeriod[];
  }>(
    `/mobile/finance/contracts/${encodeURIComponent(
      cleanId,
    )}/billing-periods`,
  );
}



/*
 * CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
 * Client -> CareTake full upfront contract funding.
 */
export async function initiateContractUpfrontPayment(
  contractId: string,
  paymentEmail?: string,
) {
  const cleanContractId =
    contractId.trim();

  if (!cleanContractId) {
    throw new Error(
      'A valid contract is required.',
    );
  }

  return authenticatedRequest<{
    success: true;
    idempotent?: boolean;
    message: string;

    data: {
      id: string;
      publicCode: string;
      checkoutUrl?: string | null;
      status: string;
      amount: number;
      currency: string;
    };
  }>(
    `/mobile/finance/contracts/payments/${encodeURIComponent(
      cleanContractId,
    )}/pay`,
    {
      method:
        'POST',

      body:
        JSON.stringify({
          ...(
            paymentEmail?.trim()
              ? {
                  paymentEmail:
                    paymentEmail.trim(),
                }
              : {}
          ),
        }),
    },
  );
}

export async function initiateContractBillingPeriodPayment(
  contractId: string,
  periodId: string,
  paymentEmail?: string,
) {
  const cleanContractId =
    contractId.trim();

  const cleanPeriodId =
    periodId.trim();

  if (
    !cleanContractId ||
    !cleanPeriodId
  ) {
    throw new Error(
      'A valid contract and billing period are required.',
    );
  }

  /*
   * Contract client payments use the shared CareTake
   * contract-payment gateway namespace.
   */
  return authenticatedRequest<{
    success: true;
    idempotent?: boolean;
    message: string;

    data: {
      id: string;
      publicCode: string;
      checkoutUrl?: string | null;
      status: string;
      amount: number;
      currency: string;
    };
  }>(
    `/mobile/finance/contracts/payments/${encodeURIComponent(
      cleanContractId,
    )}/billing-periods/${encodeURIComponent(
      cleanPeriodId,
    )}/pay`,
    {
      method:
        'POST',

      body:
        JSON.stringify({
          ...(
            paymentEmail?.trim()
              ? {
                  paymentEmail:
                    paymentEmail.trim(),
                }
              : {}
          ),
        }),
    },
  );
}


export type ContractSessionPayoutStatus =
  | 'PENDING'
  | 'EARNED'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'HELD'
  | 'CANCELLED';

export interface ContractCaretakerPayoutSupplement {
  id: string;

  currency: string;

  grossAmount: number;

  caretakeFeePercent: number;
  caretakeFeeAmount: number;

  netPayoutAmount: number;

  reason: string;

  status:
    ContractSessionPayoutStatus;

  earnedAt?: string | null;
  processingAt?: string | null;
  paidAt?: string | null;
  failedAt?: string | null;
  heldAt?: string | null;

  failureReason?: string | null;
  holdReason?: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface ContractCaretakerPayout {
  id: string;

  contractId: string;
  contractSessionId: string;

  currency: string;

  baseGrossAmount: number;
  overtimeGrossAmount: number;

  grossAmount: number;

  caretakeFeePercent: number;
  caretakeFeeAmount: number;

  netPayoutAmount: number;

  status:
    ContractSessionPayoutStatus;

  earnedAt?: string | null;
  processingAt?: string | null;
  paidAt?: string | null;
  failedAt?: string | null;
  heldAt?: string | null;

  failureReason?: string | null;
  holdReason?: string | null;
createdAt: string;
  updatedAt: string;

  contract: {
    id: string;
    publicCode: string;
    serviceType: string;
  };

  session: {
    id: string;

    serviceDate: string;

    scheduledStartAt: string;
    scheduledEndAt: string;

    isReliefCaretaker: boolean;

    booking?: {
      id: string;
      publicCode: string;
    } | null;
  };

  supplements?:
    ContractCaretakerPayoutSupplement[];
}

export interface ContractCaretakerPayoutData {
  currency: string;

  completedSessionCount: number;

  totals: {
    baseGrossAmount: number;
    overtimeGrossAmount: number;

    grossAmount: number;

    caretakeFeeAmount: number;

    netPayoutAmount: number;

    paidAmount: number;

    pendingPayoutAmount: number;
  };

  statusCounts:
    Record<string, number>;

  payouts:
    ContractCaretakerPayout[];
}

export async function getContractCaretakerPayouts() {
  return authenticatedRequest<{
    success: true;

    data:
      ContractCaretakerPayoutData;
  }>(
    '/mobile/finance/contract-payouts',
  );
}


// CARETAKE_PAYOUT_CADENCE_PHASE_C_V1
export type CaretakerPayoutCadence =
  | 'AFTER_EACH_SESSION'
  | 'WEEKLY';

export type CaretakerPayoutMethodType =
  | 'MOBILE_MONEY'
  | 'BANK';

export type CaretakerPayoutDestinationStatus =
  | 'PENDING_VERIFICATION'
  | 'ACTIVE'
  | 'REJECTED'
  | 'DISABLED';

export type MobileMoneyProvider =
  | 'MTN_MOMO'
  | 'AIRTEL_MONEY';

export interface UgandaPayoutBank {
  id:
    string;

  code:
    string;

  name:
    string;

  hasBranches:
    boolean;
}

export interface UgandaPayoutBankBranch {
  id:
    string;

  code:
    string;

  name:
    string;
}

export interface CaretakerPayoutDestination {
  id: string;

  caretakerId: string;

  type:
    CaretakerPayoutMethodType;

  status:
    CaretakerPayoutDestinationStatus;

  isDefault: boolean;

  currency: string;

  mobileMoneyProvider?:
    MobileMoneyProvider | null;

  mobileMoneyNumber?:
    string | null;

  mobileMoneyName?:
    string | null;

  bankName?:
    string | null;

  bankCode?:
    string | null;

  bankBranchCode?:
    string | null;

  bankAccountNumber?:
    string | null;

  bankAccountName?:
    string | null;

  verifiedAt?:
    string | null;

  rejectedAt?:
    string | null;

  rejectionReason?:
    string | null;

  disabledAt?:
    string | null;

  createdAt:
    string;

  updatedAt:
    string;
}

export interface UpsertCaretakerPayoutDestinationInput {
  type:
    CaretakerPayoutMethodType;

  mobileMoneyProvider?:
    MobileMoneyProvider;

  mobileMoneyNumber?:
    string;

  mobileMoneyName?:
    string;

  bankName?:
    string;

  bankCode?:
    string;

  bankBranchCode?:
    string;

  bankAccountNumber?:
    string;

  bankAccountName?:
    string;
}

export async function getUgandaPayoutBanks() {
  return authenticatedRequest<{
    success:
      true;

    data:
      UgandaPayoutBank[];
  }>(
    '/mobile/finance/payout-destinations/banks',
  );
}

export async function getUgandaPayoutBankBranches(
  bankId:
    string,
) {
  const cleanId =
    bankId.trim();

  if (!cleanId) {
    throw new Error(
      'A valid bank is required.',
    );
  }

  return authenticatedRequest<{
    success:
      true;

    data:
      UgandaPayoutBankBranch[];
  }>(
    `/mobile/finance/payout-destinations/banks/${encodeURIComponent(
      cleanId,
    )}/branches`,
  );
}

export async function getDefaultCaretakerPayoutDestination() {
  return authenticatedRequest<{
    success: true;

    data:
      CaretakerPayoutDestination |
      null;
  }>(
    '/mobile/finance/payout-destinations/default',
  );
}

/*
 * CARETAKE_PAYOUT_CADENCE_PHASE_C_V1
 */
export async function getCaretakerPayoutCadence() {
  return authenticatedRequest<{
    success: true;

    data: {
      payoutCadence:
        CaretakerPayoutCadence;
    };
  }>(
    '/mobile/finance/payout-destinations/cadence',
  );
}

export async function updateCaretakerPayoutCadence(
  payoutCadence:
    CaretakerPayoutCadence,
) {
  return authenticatedRequest<{
    success: true;

    message: string;

    data: {
      payoutCadence:
        CaretakerPayoutCadence;
    };
  }>(
    '/mobile/finance/payout-destinations/cadence',
    {
      method:
        'PUT',

      body:
        JSON.stringify({
          payoutCadence,
        }),
    },
  );
}

export async function saveDefaultCaretakerPayoutDestination(
  input:
    UpsertCaretakerPayoutDestinationInput,
) {
  return authenticatedRequest<{
    success: true;

    message: string;

    data:
      CaretakerPayoutDestination;
  }>(
    '/mobile/finance/payout-destinations/default',
    {
      method:
        'PUT',

      body:
        JSON.stringify(
          input,
        ),
    },
  );
}

export async function disableDefaultCaretakerPayoutDestination() {
  return authenticatedRequest<{
    success: true;

    data:
      CaretakerPayoutDestination;
  }>(
    '/mobile/finance/payout-destinations/default',
    {
      method:
        'DELETE',
    },
  );
}
