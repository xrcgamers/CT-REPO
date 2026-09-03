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

export async function declarePhysicalPayment(
  sessionId: string,
  declaredAmount: number,
  notes?: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;

    data: {
      payment: PhysicalPayment;
      amountDifference: number;
    };
  }>(
    `/mobile/finance/sessions/${encodeURIComponent(
      sessionId,
    )}/physical-payment`,
    {
      method: 'POST',

      body: JSON.stringify({
        declaredAmount,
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