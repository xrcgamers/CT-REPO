import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export type CaretakerContractBucket =
  | 'NEEDS_RESPONSE'
  | 'ACTIVE'
  | 'PAST';

export type CaretakerContractActions = {
  canAccept: boolean;
  canDecline: boolean;
};

export type CaretakerContractSessionActions = {
  canRequestRelief: boolean;
  canOpenActiveCare: boolean;
  canAcceptTimeChange?: boolean;
  canDeclineTimeChange?: boolean;
};

export type CaretakerContractScheduleDay = {
  id: string;
  dayOfWeek: number;
  startTime?: string | null;
  endTime?: string | null;
  startMinute?: number | null;
  endMinute?: number | null;
  active?: boolean;
};

export type CaretakerContractPricingSnapshot = {
  currency: string;
  finalAmount: number | string;
};

export type CaretakerContractServiceLocation = {
  id?: string;
  label?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  address?: string | null;
  district?: string | null;
  city?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
};

export type CaretakerContractBooking = {
  id: string;
  publicCode: string;
  status: string;
};

export type CaretakerContractSession = {
  id: string;
  status: string;

  scheduledStartAt: string;
  scheduledEndAt: string;

  assignedCaretakerId?: string | null;

  /*
   * Backend authoritative pending schedule-change field.
   */
  requestedStartAt?: string | null;

  /*
   * UI aliases populated by normalizeContractSession().
   */
  proposedStartAt?: string | null;
  proposedEndAt?: string | null;
  timeChangeRequestedAt?: string | null;
  timeChangeAcceptedAt?: string | null;
  timeChangeRejectedAt?: string | null;
  timeChangeRejectionReason?: string | null;

  reliefRequestedAt?: string | null;
  reliefRequestReason?: string | null;
  reliefApprovedAt?: string | null;
  proposedReliefCaretakerId?: string | null;
  isReliefCaretaker?: boolean;

  booking?: CaretakerContractBooking | null;

  actions?: CaretakerContractSessionActions;
};

export type CaretakerContractAmendment = {
  id: string;
  type?: string;
  status: string;
  reason?: string | null;
  createdAt: string;

  clientAcknowledgedAt?: string | null;
  caretakerAcknowledgedAt?: string | null;

  effectiveFrom?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;

  [key: string]: unknown;
};

export type CaretakerContractSummary = {
  id: string;
  publicCode: string;

  status: string;
  bucket: CaretakerContractBucket;

  actions?: CaretakerContractActions;

  recipientName: string;
  serviceType: string;

  duration: string;
  frequency: string;

  startDate: string;
  endDate: string;

  dailyDurationMinutes: number;

  sameCaretakerPreferred: boolean;

  specialInstructions?: string | null;

  activityNames: string[];

  clientAcceptedAt?: string | null;
  caretakerAcceptedAt?: string | null;

  scheduleDays:
    CaretakerContractScheduleDay[];

  pricingSnapshot:
    CaretakerContractPricingSnapshot | null;

  serviceLocation:
    CaretakerContractServiceLocation | null;

  sessions:
    CaretakerContractSession[];

  amendments?:
    CaretakerContractAmendment[];
};

export type CaretakerContractDetail =
  CaretakerContractSummary;

function normalizeContractSession(
  session:
    CaretakerContractSession,
): CaretakerContractSession {
  const requestedStartAt =
    session.requestedStartAt ??
    session.proposedStartAt ??
    null;

  let proposedEndAt =
    session.proposedEndAt ??
    null;

  if (
    requestedStartAt &&
    !proposedEndAt
  ) {
    const currentStart =
      new Date(
        session.scheduledStartAt,
      );

    const currentEnd =
      new Date(
        session.scheduledEndAt,
      );

    const requestedStart =
      new Date(
        requestedStartAt,
      );

    const durationMs =
      currentEnd.getTime() -
      currentStart.getTime();

    if (
      !Number.isNaN(
        requestedStart.getTime(),
      ) &&
      Number.isFinite(
        durationMs,
      ) &&
      durationMs > 0
    ) {
      proposedEndAt =
        new Date(
          requestedStart.getTime() +
            durationMs,
        ).toISOString();
    }
  }

  return {
    ...session,

    requestedStartAt,

    proposedStartAt:
      requestedStartAt,

    proposedEndAt,
  };
}

function normalizeCaretakerContract<
  T extends CaretakerContractSummary
>(
  contract: T,
): T {
  return {
    ...contract,

    sessions:
      contract.sessions.map(
        normalizeContractSession,
      ),
  };
}

type ApiEnvelope<T> = {
  success: boolean;
  message?: string;
  data: T;
};

export async function listCaretakerContracts() {
  const response =
    await authenticatedRequest<
      ApiEnvelope<
        CaretakerContractSummary[]
      >
    >(
      '/mobile/caretaker/contracts',
    );

  return (
    response.data ??
    []
  ).map(
    normalizeCaretakerContract,
  );
}

export async function getCaretakerContract(
  contractId: string,
) {
  const response =
    await authenticatedRequest<
      ApiEnvelope<CaretakerContractDetail>
    >(
      `/mobile/caretaker/contracts/${encodeURIComponent(
        contractId,
      )}`,
    );

  return normalizeCaretakerContract(
    response.data,
  );
}

export async function acceptCaretakerContract(
  contractId: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/caretaker/contracts/${encodeURIComponent(
      contractId,
    )}/accept`,
    {
      method: 'POST',
    },
  );
}

export async function declineCaretakerContract(
  contractId: string,
  reason: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/caretaker/contracts/${encodeURIComponent(
      contractId,
    )}/decline`,
    {
      method: 'POST',

      body: JSON.stringify({
        reason,
      }),
    },
  );
}

export async function acceptContractTimeChange(
  contractId: string,
  contractSessionId: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${encodeURIComponent(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/accept-time-change`,
    {
      method: 'POST',
    },
  );
}

export async function declineContractTimeChange(
  contractId: string,
  contractSessionId: string,
  reason = '',
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${encodeURIComponent(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/decline-time-change`,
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

export async function requestContractRelief(
  contractId: string,
  contractSessionId: string,
  reason: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${encodeURIComponent(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/request-relief`,
    {
      method: 'POST',

      body: JSON.stringify({
        reason,
      }),
    },
  );
}

export async function matchContractRelief(
  contractId: string,
  contractSessionId: string,
) {
  return authenticatedRequest<
    ApiEnvelope<unknown>
  >(
    `/mobile/contracts/${encodeURIComponent(
      contractId,
    )}/sessions/${encodeURIComponent(
      contractSessionId,
    )}/match-relief`,
    {
      method: 'POST',
    },
  );
}

export async function acknowledgeCaretakerContractAmendment(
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
