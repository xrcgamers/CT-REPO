import { authenticatedRequest } from '@/lib/authenticated-request';

export type ContractDay =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export type ContractFrequency =
  | 'THREE_DAYS_WEEK'
  | 'FIVE_DAYS_WEEK';

export type ContractDuration =
  | 'ONE_MONTH'
  | 'TWO_MONTHS'
  | 'THREE_MONTHS';

export type ContractStatus =
  | 'DRAFT'
  | 'PENDING_STAFF_APPROVAL'
  | 'PENDING_CLIENT_PAYMENT'
  | 'PENDING_CT_CONFIRMATION'
  | 'PENDING_CLIENT_ACCEPTANCE'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'TERMINATED';

export interface ContractScheduleDayInput {
  dayOfWeek: ContractDay;
  startTime: string;
  endTime: string;
}

export interface CreateContractRequestInput {
  serviceType: string;
  recipientName?: string;
  serviceLocationId: string;
  frequency: ContractFrequency;
  startDate: string;
  endDate: string;
  activityNames: string[];
  carePlanSnapshot?: Record<string, unknown>;
  scheduleDays: ContractScheduleDayInput[];
  sameCaretakerPreferred: boolean;
  preferredCaretakerId?: string;
  notes?: string;
}

export interface ContractScheduleDay {
  id: string;
  dayOfWeek: ContractDay;
  startTime: string;
  durationMinutes: number;
  active: boolean;
}

export interface ContractPricingSnapshot {
  id: string;
  currency: string;
  baseAmount?: number;
  finalAmount: number;
  calculationDetails?: unknown;
}

export interface ContractServiceLocation {
  id: string;
  label?: string | null;
  addressText?: string | null;
  city?: string | null;
  district?: string | null;
  region?: string | null;
  country?: string | null;
}

export interface ContractCaretaker {
  id: string;
  publicCode: string;

  user: {
    firstName: string;
    lastName: string;
    profilePhoto?: string | null;
  };
}

export interface ContractOvertimeCharge {
  id: string;

  currency: string;

  requestedMinutes: number;
  normalPaidMinutes: number;
  freeThresholdMinutes: number;
  billableMinutes: number;

  overtimeHourlyRate: number;

  amountDue: number;
  amountPaid: number;

  status:
    | 'NOT_REQUIRED'
    | 'PAYMENT_REQUIRED'
    | 'PENDING_PAYMENT'
    | 'PAID'
    | 'CANCELLED'
    | 'REFUNDED';

  paymentRequiredAt?: string | null;
  paidAt?: string | null;

  createdAt?: string;
  updatedAt?: string;
}

export interface ContractOperationalSession {
  id: string;

  status: string;

  startedAt?: string | null;
  finishRequestedAt?: string | null;
  completionConfirmedAt?: string | null;
  completedAt?: string | null;

  actualWorkedSeconds?: number | null;

  overtimeStartedAt?: string | null;
}

export interface ClientContractSessionActions {
  canRequestTimeChange: boolean;
  canApproveRelief: boolean;
  canOpenCare: boolean;
  timeChangePending: boolean;
  reliefPending: boolean;
}

export interface ClientContractSession {
  id: string;
  serviceDate: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  status: string;
  canClientCancel?: boolean;
  cancellationCutoffAt?: string | null;
  cancellationLockedReason?: string | null;
  proposedStartAt?: string | null;
  proposedEndAt?: string | null;
  timeChangeRequestedAt?: string | null;
  timeChangeAcceptedAt?: string | null;
  timeChangeRejectedAt?: string | null;
  timeChangeRejectionReason?: string | null;
  assignedCaretaker?: ContractCaretaker | null;
  reliefRequestedAt?: string | null;
  reliefApprovedAt?: string | null;
  reliefRequestReason?: string | null;
  proposedReliefCaretakerId?: string | null;
  proposedReliefCaretaker?: ContractCaretaker | null;
  isReliefCaretaker?: boolean;

  actions?:
    ClientContractSessionActions;

  booking?: {
    id: string;
    publicCode: string;
    status: string;

    session?: ContractOperationalSession | null;
  } | null;

  overtimeCharge?:
    | ContractOvertimeCharge
    | null;
}

export interface ClientContractSummary {
  id: string;
  publicCode: string;
  serviceType: string;
  recipientName: string;
  duration: ContractDuration;
  frequency: ContractFrequency;
  startDate: string;
  endDate: string;
  dailyDurationMinutes: number;
  activityNames: string[];
  sameCaretakerPreferred: boolean;
  specialInstructions?: string | null;
  status: ContractStatus;
  createdAt?: string;
  scheduleDays: ContractScheduleDay[];
  pricingSnapshot?: ContractPricingSnapshot | null;
  serviceLocation?: ContractServiceLocation | null;
  primaryCaretaker?: ContractCaretaker | null;
}

export interface ClientContractDetail
  extends ClientContractSummary {
  actions?: {
    canCancelContract: boolean;
    canRequestAmendment: boolean;
  };

  sessions: ClientContractSession[];

  amendments?: Array<{
    id: string;
    type: string;
    status: string;
    reason?: string | null;
    createdAt: string;

    clientAcknowledgedAt?: string | null;
    caretakerAcknowledgedAt?: string | null;

    effectiveFrom?: string | null;
    rejectedAt?: string | null;
    rejectionReason?: string | null;

    previousValues?: unknown;
    proposedValues?: unknown;
  }>;
}

/**
 * Options are controlled by the active PricingPolicy.
 * The mobile application must not invent duration/frequency availability.
 */
export interface ContractPricingDurationOption {
  code: ContractDuration;
  label: string;
  months: number;
}

export interface ContractPricingFrequencyOption {
  code: ContractFrequency;
  label: string;
  daysPerWeek: number;
  weeklyRate: number;
}

export interface ContractPricingOptions {
  pricingPolicyVersion: string;
  currency: string;

  durations: ContractPricingDurationOption[];

  frequencies: ContractPricingFrequencyOption[];

  dailyCare: {
    minimumMinutes: number;
    normalPaidMinutes: number;
    freeThresholdMinutes: number;
    maximumMinutes: number;
    overtimeHourlyRate: number;
  };
}

export interface ContractPriceQuoteInput {
  frequency: ContractFrequency;
  startDate: string;
  endDate: string;
  scheduleDays: ContractScheduleDayInput[];
}

export interface ContractPriceQuote {
  pricingPolicyId: string;
  pricingPolicyVersion: string;
  currency: string;
  frequency: ContractFrequency;
  weeklyRate: number;
  serviceDateCount: number;
  requiredDays: number;
  finalAmount: number;
}

interface ApiEnvelope<T> {
  success: true;
  message?: string;
  data: T;
}

function safeContractId(
  contractId: string,
) {
  const clean =
    contractId?.trim();

  if (
    !clean ||
    clean === 'index' ||
    clean === 'undefined' ||
    clean === 'null'
  ) {
    throw new Error(
      'A valid contract ID is required.',
    );
  }

  return encodeURIComponent(
    clean,
  );
}

/**
 * Active contract pricing configuration.
 */
export function getContractPricingOptions() {
  return authenticatedRequest<
    ApiEnvelope<ContractPricingOptions>
  >(
    '/mobile/pricing/contract-options',
  );
}

/**
 * Authoritative live contract price preview.
 *
 * The backend calculates this using the active PricingPolicy.
 * Do not reproduce the price calculation on mobile.
 */
export function getContractPriceQuote(
  input: ContractPriceQuoteInput,
) {
  return authenticatedRequest<
    ApiEnvelope<ContractPriceQuote>
  >(
    '/mobile/pricing/contract-quote',
    {
      method: 'POST',

      body:
        JSON.stringify(
          input,
        ),
    },
  );
}

export function listClientContracts() {
  return authenticatedRequest<
    ApiEnvelope<ClientContractSummary[]>
  >(
    '/mobile/client/contracts',
  );
}

export function getClientContract(
  contractId: string,
) {
  return authenticatedRequest<
    ApiEnvelope<ClientContractDetail>
  >(
    `/mobile/client/contracts/${safeContractId(
      contractId,
    )}`,
  );
}

export function createClientContract(
  input: CreateContractRequestInput,
) {
  return authenticatedRequest<
    ApiEnvelope<ClientContractDetail>
  >(
    '/mobile/client/contracts',
    {
      method: 'POST',

      body:
        JSON.stringify(
          input,
        ),
    },
  );
}

export function updatePendingClientContract(
  contractId: string,
  input: Partial<CreateContractRequestInput>,
) {
  return authenticatedRequest<
    ApiEnvelope<ClientContractDetail>
  >(
    `/mobile/client/contracts/${safeContractId(
      contractId,
    )}/edit`,
    {
      method: 'POST',

      body:
        JSON.stringify(
          input,
        ),
    },
  );
}

export function requestClientContractAmendment(
  contractId: string,
  input:
    Partial<CreateContractRequestInput> & {
      reason: string;
    },
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/client/contracts/${safeContractId(
      contractId,
    )}/amendments`,
    {
      method: 'POST',

      body:
        JSON.stringify(
          input,
        ),
    },
  );
}

export function cancelClientContract(
  contractId: string,
  reason: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/client/contracts/${safeContractId(
      contractId,
    )}/cancel`,
    {
      method: 'POST',

      body:
        JSON.stringify({
          notes:
            reason.trim(),
        }),
    },
  );
}

export function cancelClientContractSession(
  contractId: string,
  contractSessionId: string,
  reason: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${safeContractId(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/cancel`,
    {
      method: 'POST',

      body:
        JSON.stringify({
          reason:
            reason.trim(),
        }),
    },
  );
}

export function requestClientContractTimeChange(
  contractId: string,
  contractSessionId: string,
  requestedStartAt: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${safeContractId(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/request-time-change`,
    {
      method: 'POST',

      body:
        JSON.stringify({
          requestedStartAt,
        }),
    },
  );
}

export function approveClientContractRelief(
  contractId: string,
  contractSessionId: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${safeContractId(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/approve-relief`,
    {
      method: 'POST',
    },
  );
}

export async function cancelClientContractSessions(
  contractId: string,
  contractSessionIds: string[],
  reason: string,
) {
  const ids = [
    ...new Set(
      contractSessionIds.filter(
        Boolean,
      ),
    ),
  ];

  if (!ids.length) {
    throw new Error(
      'Select at least one care session.',
    );
  }

  const results = [];

  for (
    const contractSessionId
    of ids
  ) {
    results.push(
      await cancelClientContractSession(
        contractId,
        contractSessionId,
        reason,
      ),
    );
  }

  return results;
}

export async function requestClientContractTimeChanges(
  contractId: string,
  changes: Array<{
    contractSessionId: string;
    requestedStartAt: string;
  }>,
) {
  if (!changes.length) {
    throw new Error(
      'Select at least one care session.',
    );
  }

  const results = [];

  for (
    const change
    of changes
  ) {
    results.push(
      await requestClientContractTimeChange(
        contractId,
        change.contractSessionId,
        change.requestedStartAt,
      ),
    );
  }

  return results;
}


export function acknowledgeContractAmendment(
  amendmentId: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contract-amendments/${encodeURIComponent(
      amendmentId,
    )}/acknowledge`,
    {
      method: 'PATCH',
    },
  );
}
