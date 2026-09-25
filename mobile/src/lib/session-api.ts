import { authenticatedRequest } from '@/lib/authenticated-request';


export type MobileSessionEventType =
  | 'CT_EN_ROUTE'
  | 'CT_ARRIVED'
  | 'PIN_VERIFIED'
  | 'SESSION_STARTED'
  | 'ACTIVITY_STARTED'
  | 'ACTIVITY_COMPLETED'
  | 'ACTIVITY_ADDED'
  | 'ACTIVITY_REMOVED'
  | 'ACTIVITY_FLAGGED'
  | 'EVIDENCE_ATTACHED'
  | 'EXTENSION_REQUESTED'
  | 'EXTENSION_ACCEPTED'
  | 'EXTENSION_DECLINED'
  | 'OVERTIME_STARTED'
  | 'FINISH_REQUESTED'
  | 'CLIENT_CONFIRMED_COMPLETION'
  | 'SESSION_AUTO_COMPLETED'
  | 'LOCATION_UPDATE'
  | 'STAFF_OVERRIDE'
  | 'PHYSICAL_PAYMENT_DECLARED'
  | 'PHYSICAL_PAYMENT_CONFIRMED';

export interface MobileSessionEvent {
  id: string;
  type: MobileSessionEventType;
  occurredAt: string;
  metadata?: Record<string, unknown> | null;
}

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
    | 'COMPLETION_CONFIRMED'
    | 'COMPLETED'
    | 'COMPLETED_AUTO'
    | 'CANCELLED';

  scheduledStartAt: string;
  scheduledEndAt: string;

  enRouteAt?: string | null;
  arrivedAt?: string | null;
  startedAt?: string | null;

  finishRequestedAt?: string | null;
  completionConfirmedAt?: string | null;
  paymentConfirmedAt?: string | null;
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
  events: MobileSessionEvent[];
  billing?: {
    currency: string;
    requestedMinutes: number | null;
    workedMinutes: number | null;
    estimatedAmount: number;
    estimatedCareAmount: number;
    actualCareAmount: number;
    clientTransportAmount: number;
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
      body: JSON.stringify({}),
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
  payload?: { notes?: string },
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
  _accessToken: string,
  sessionId: string,
  activityId: string,
) {
  return authenticatedRequest<any>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/activities/${encodeURIComponent(
      activityId,
    )}/start`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    },
  );
}

export async function completeSessionActivity(
  _accessToken: string,
  sessionId: string,
  activityId: string,
) {
  return authenticatedRequest<any>(
    `/mobile/sessions/${encodeURIComponent(
      sessionId,
    )}/activities/${encodeURIComponent(
      activityId,
    )}/complete`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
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

export async function addSessionActivity(sessionId:string,payload:{title:string;notes?:string}) {
  return authenticatedRequest<any>(`/mobile/sessions/${encodeURIComponent(sessionId)}/activities`,{method:'POST',body:JSON.stringify(payload)});
}
export async function removeSessionActivity(sessionId:string,activityId:string,reason?:string) {
  return authenticatedRequest<any>(`/mobile/sessions/${encodeURIComponent(sessionId)}/activities/${encodeURIComponent(activityId)}/remove`,{method:'POST',body:JSON.stringify({reason:reason?.trim()||'Removed by client'})});
}
export async function flagSessionActivity(sessionId:string,activityId:string,payload:{reason:string}) {
  return authenticatedRequest<any>(`/mobile/sessions/${encodeURIComponent(sessionId)}/activities/${encodeURIComponent(activityId)}/flag`,{method:'POST',body:JSON.stringify(payload)});
}
