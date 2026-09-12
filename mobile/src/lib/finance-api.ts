import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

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
      thresholdAmount: number;
      settlementDeadlineDays: number;
      gracePeriodDays: number;
      matchingRestricted: boolean;
    };
  }>('/mobile/finance/settlement-status');
}

export async function initiateCommissionPayment(paymentEmail?: string) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: { checkoutUrl?: string | null };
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

