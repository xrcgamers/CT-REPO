import { authenticatedRequest } from '@/lib/authenticated-request';
import type { ServiceType } from '@/types/booking';

export type CaretakerTransportLegMode =
  | 'WALK'
  | 'BODA'
  | 'PUBLIC_TAXI'
  | 'OWN_TRANSPORT';

export interface CaretakerTransportJourneyLeg {
  id: string;
  sequence: number;
  mode: CaretakerTransportLegMode;

  originLatitude: number;
  originLongitude: number;

  destinationLatitude: number;
  destinationLongitude: number;

  originTaxiNodeId?: string | null;
  destinationTaxiNodeId?: string | null;

  distanceMeters: number;
  durationSeconds: number;
  amount: number;

  routeProvider?: string | null;
  calculationDetails?: unknown;
}

export interface CaretakerOperationalJourney {
  id: string;

  status:
    | 'ESTIMATED'
    | 'SELECTED'
    | 'REPLACED';

  purpose:
    | 'MATCHING_QUOTE'
    | 'OPERATIONAL_ROUTE';

  locationBasis:
    | 'GENERALIZED_CLIENT_LOCATION'
    | 'EXACT_CLIENT_LOCATION';

  billable: boolean;

  totalDistanceMeters: number;
  totalDurationSeconds: number;
  totalTransportAmount: number;

  finalLegDistanceMeters: number;
  transferCount: number;

  routeProvider?: string | null;

  pricingPolicyId?: string | null;
  pricingPolicyVersion?: number | null;

  calculatedAt: string;
  selectedAt?: string | null;

  legs: CaretakerTransportJourneyLeg[];
}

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

    transportJourneys?: CaretakerOperationalJourney[];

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

// =========================================================
// CT TRANSPORT AVAILABILITY
// =========================================================

export type CaretakerTransportMode =
  | 'BODA'
  | 'PUBLIC_TAXI'
  | 'OWN_TRANSPORT';

export async function getCaretakerTransportModes(
  accessToken: string,
) {
  return request<{
    success: true;
    data: {
      modes: CaretakerTransportMode[];
    };
  }>(
    '/mobile/caretaker/transport-modes',
    accessToken,
  );
}

export async function updateCaretakerTransportModes(
  accessToken: string,
  modes: CaretakerTransportMode[],
) {
  return request<{
    success: true;
    data: {
      modes: CaretakerTransportMode[];
    };
  }>(
    '/mobile/caretaker/transport-modes',
    accessToken,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ modes }),
    },
  );
}
