import { authenticatedRequest } from '@/lib/authenticated-request';
import type { ServiceType } from '@/types/booking';

export interface CaretakerAssignmentOffer {
  id: string;
  bookingId: string;
  caretakerId: string;

  status: string;

  offeredAt: string;
  expiresAt: string;

  sequenceNumber: number;
  matchingRound: number;

  distanceMeters?: number | null;
  matchingScore?: number | null;

  booking: {
    id: string;
    publicCode: string;

    serviceType: ServiceType;

    bookingMode:
      | 'NOW'
      | 'SOON'
      | 'SCHEDULED';

    requestedStartAt: string;
    requestedDurationMinutes: number;

    notes?: string | null;
    specialInstructions?: string | null;

    serviceLocation: {
      id: string;

      label?: string | null;
      addressText: string;

      city?: string | null;
      district?: string | null;
      region?: string | null;
      country?: string | null;
    };

    activities: Array<{
      id: string;
      title: string;

      description?: string | null;
      sortOrder?: number;
    }>;
  };

  reservation?: {
    id: string;

    scheduledStartAt: string;
    scheduledEndAt: string;

    expiresAt: string;
    status: string;
  } | null;
}

async function request<T>(
  path: string,
  _accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  return authenticatedRequest<T>(path, init);
}

export async function listCaretakerOffers(
  accessToken: string,
) {
  return request<{
    success: true;
    data: CaretakerAssignmentOffer[];
  }>(
    '/mobile/caretaker/assignments/offers',
    accessToken,
  );
}

export async function acceptCaretakerOffer(
  accessToken: string,
  attemptId: string,
) {
  return request<{
    success: true;
    message: string;

    data: {
      bookingId: string;

      assignment: {
        id: string;
        bookingId: string;
        caretakerId: string;
        status: string;
      };

      session: {
        id: string;
        publicCode: string;
        bookingId: string;

        status: string;

        scheduledStartAt: string;
        scheduledEndAt: string;
      };
    };
  }>(
    `/mobile/caretaker/assignments/${encodeURIComponent(
      attemptId,
    )}/accept`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export async function declineCaretakerOffer(
  accessToken: string,
  attemptId: string,
) {
  return request<{
    success: true;
    message: string;

    data: {
      bookingId: string;
      attemptId: string;

      nextMatchingStep?: unknown;
    };
  }>(
    `/mobile/caretaker/assignments/${encodeURIComponent(
      attemptId,
    )}/decline`,
    accessToken,
    {
      method: 'POST',
    },
  );
}

export interface CaretakerAssignment {
  id: string;
  bookingId: string;
  caretakerId: string;

  type: string;

  status:
    | 'ACTIVE'
    | 'COMPLETED'
    | 'CANCELLED';

  scheduledStartAt: string;
  scheduledEndAt: string;

  booking: {
    id: string;
    publicCode: string;

    serviceType:
      | 'BABY_CARE'
      | 'ELDERLY_CARE'
      | 'SPECIAL_NEEDS_CARE'
      | 'HOME_CARE';

    bookingMode:
      | 'NOW'
      | 'SOON'
      | 'SCHEDULED';

    status: string;

    requestedStartAt: string;
    requestedDurationMinutes: number;

    client: {
      id: string;
      firstName: string;

      lastName?: string | null;
      phone?: string | null;
      profilePhoto?: string | null;
    };

    serviceLocation: {
      id: string;

      label?: string | null;
      addressText: string;

      city?: string | null;
      district?: string | null;
      region?: string | null;
      country?: string | null;

      latitude: number;
      longitude: number;
    };
    activities: Array<{
      id: string;
      title: string;

      description?: string | null;
      sortOrder?: number;
    }>;

    session?: {
      id: string;
      publicCode: string;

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

      activities?: Array<{
        id: string;
        title: string;

        description?: string | null;
        status: string;
      }>;
    } | null;
  };
}

export async function listCaretakerAssignments(
  accessToken: string,
) {
  return request<{
    success: true;
    data: CaretakerAssignment[];
  }>(
    '/mobile/caretaker/assignments',
    accessToken,
  );
}


export async function withdrawCaretakerAssignment(
  accessToken: string,
  assignmentId: string,
  reason: string,
) {
  return request<{
    success: true;
    message: string;
    data: { bookingId: string; assignmentId: string };
  }>(
    `/mobile/caretaker/assignments/active/${encodeURIComponent(assignmentId)}/withdraw`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ reason: reason.trim() }),
    },
  );
}
