import { authenticatedRequest } from '@/lib/authenticated-request';

export interface MobileSession {
  id: string;
  publicCode: string;

  bookingId: string;
  clientId: string;
  caretakerId: string;

  status:
    | 'UPCOMING'
    | 'CT_EN_ROUTE'
    | 'CT_ARRIVED'
    | 'IN_PROGRESS'
    | 'COMPLETION_REQUESTED'
    | 'COMPLETED'
    | 'COMPLETED_AUTO'
    | 'CANCELLED';

  scheduledStartAt: string;
  scheduledEndAt: string;

  enRouteAt?: string | null;
  arrivedAt?: string | null;
  startedAt?: string | null;

  finishRequestedAt?: string | null;
  completedAt?: string | null;

  actualWorkedSeconds?: number | null;

  booking: {
  id: string;
  publicCode: string;

  serviceType: string;

  pricingSnapshot?: {
    id: string;
    currency: string;
    finalAmount: number;
    durationMinutes?: number | null;
    appliedHourlyRate?: number | null;
  } | null;

  serviceLocation: {
      id: string;

      label?: string | null;
      addressText: string;

      city?: string | null;
      district?: string | null;

      latitude: number;
      longitude: number;
    };
  };

  caretaker: {
    id: string;
    publicCode: string;

    user: {
      firstName: string;

      lastName?: string | null;
      profilePhoto?: string | null;
    };
  };

  activities: Array<{
    id: string;
    title: string;

    description?: string | null;

    status:
      | 'PENDING'
      | 'IN_PROGRESS'
      | 'COMPLETED'
      | 'CANNOT_PERFORM'
      | 'REQUIRES_REVIEW'
      | 'REMOVED';

    startedAt?: string | null;
    completedAt?: string | null;
  }>;
  billing?: {
  currency: string;
  hourlyRate: number;
  actualBillableMinutes: number;
  expectedAmount: number;
} | null;

}

async function request<T>(
  path: string,
  _accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  return authenticatedRequest<T>(path, init);
}

export async function getSession(
  accessToken: string,
  sessionId: string,
) {
  return request<{
    success: true;
    data: MobileSession;
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}`,
    accessToken,
  );
}

export async function markSessionEnRoute(
  accessToken: string,
  sessionId: string,
) {
  return request<{
    success: true;
    message: string;
    data: MobileSession;
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/en-route`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export async function markSessionArrived(
  accessToken: string,
  sessionId: string,
  location: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  },
) {
  return request<{
    success: true;
    message: string;
    data: MobileSession;
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/arrive`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(location),
    },
  );
}

export async function verifySessionPin(
  accessToken: string,
  sessionId: string,
  pin: string,
) {
  return request<{
    success: true;
    message: string;
    data: MobileSession;
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/verify-pin`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        pin,
      }),
    },
  );
}

export async function requestSessionFinish(
  accessToken: string,
  sessionId: string,
) {
  return request<{
    success: true;
    message: string;

    data: {
      session: MobileSession;
      actualWorkedSeconds: number;
      autoCompleteAt: string;
    };
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/request-finish`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export async function startSessionActivity(
  accessToken: string,
  sessionId: string,
  activityId: string,
) {
  return request<any>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/activities/${encodeURIComponent(
      activityId,
    )}/start`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export async function completeSessionActivity(
  accessToken: string,
  sessionId: string,
  activityId: string,
) {
  return request<any>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/activities/${encodeURIComponent(
      activityId,
    )}/complete`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export async function issueSessionStartPin(
  accessToken: string,
  sessionId: string,
) {
  return request<{
    success: true;
    message: string;

    data: {
      sessionId: string;
      pin: string;
      expiresAt: string;
    };
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/start-pin`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export async function confirmSessionCompletion(
  accessToken: string,
  sessionId: string,
) {
  return request<{
    success: true;
    message: string;
    data: MobileSession;
  }>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/confirm-completion`,
    accessToken,
    {
      method: 'POST',
    },
  );
}