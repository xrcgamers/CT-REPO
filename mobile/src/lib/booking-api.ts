// CARETAKE_CONFIRM_BOUNDARY_TRACE_V1
// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_PRICING_BACKBONE_V2_1
export type { ServiceLocation } from '@/types/booking';
import { authenticatedRequest } from '@/lib/authenticated-request';

import type {
  CareRecipient,
  CreateBookingPayload,
  CreateCareRecipientPayload,
  CreateServiceLocationPayload,
  NearbyCaretaker,
  ServiceLocation,
  ServiceType,
  UpdateCareRecipientPayload,
} from '@/types/booking';

async function request<T>(
  path: string,
  _accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  return authenticatedRequest<T>(path, init);
}

export async function listCareRecipients(
  accessToken: string,
) {
  return request<{
    success: true;
    data: CareRecipient[];
  }>(
    '/mobile/client/care-recipients',
    accessToken,
  );
}

export async function createCareRecipient(
  accessToken: string,
  payload: CreateCareRecipientPayload,
) {
  return request<{
    success: true;
    message: string;
    data: CareRecipient;
  }>(
    '/mobile/client/care-recipients',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateCareRecipient(
  accessToken: string,
  recipientId: string,
  payload: UpdateCareRecipientPayload,
) {
  return request<{
    success: true;
    message: string;
    data: CareRecipient;
  }>(
    `/mobile/client/care-recipients/${encodeURIComponent(
      recipientId,
    )}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteCareRecipient(
  accessToken: string,
  recipientId: string,
) {
  return request<{
    success: true;
    message: string;
    data?: unknown;
  }>(
    `/mobile/client/care-recipients/${encodeURIComponent(
      recipientId,
    )}`,
    accessToken,
    {
      method: 'DELETE',
    },
  );
}

export async function listServiceLocations(
  accessToken: string,
) {
  return request<{
    success: true;
    data: ServiceLocation[];
  }>(
    '/mobile/client/service-locations',
    accessToken,
  );
}

export async function createServiceLocation(
  accessToken: string,
  payload: CreateServiceLocationPayload,
) {
  return request<{
    success: true;
    message: string;
    data: ServiceLocation;
  }>(
    '/mobile/client/service-locations',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateServiceLocation(
  accessToken: string,
  locationId: string,
  payload: Partial<CreateServiceLocationPayload>,
) {
  return request<{
    success: true;
    message: string;
    data: ServiceLocation;
  }>(
    `/mobile/client/service-locations/${encodeURIComponent(
      locationId,
    )}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteServiceLocation(
  accessToken: string,
  locationId: string,
) {
  return request<{
    success: true;
    message: string;
  }>(
    `/mobile/client/service-locations/${encodeURIComponent(
      locationId,
    )}`,
    accessToken,
    {
      method: 'DELETE',
    },
  );
}

export type ClientBookingStatus =
  | 'DRAFT' | 'QUOTED' | 'SUBMITTED' | 'CONFIRMED' | 'SCHEDULED' | 'MATCHING'
  | 'CT_OFFERED' | 'CT_MATCHED' | 'AWAITING_CLIENT_CODE' | 'CT_EN_ROUTE' | 'CT_ARRIVED'
  | 'IN_PROGRESS' | 'COMPLETION_PENDING' | 'COMPLETION_REQUESTED' | 'COMPLETION_CONFIRMED'
  | 'PAYMENT_PENDING' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'INCIDENT_REVIEW' | 'DISPUTED';

export interface BookingPricingSnapshot {
  id: string;
  pricingPolicyId: string;
  calculationType: string;
  currency: string;

  baseAmount: number;
  adjustmentsAmount: number;
  transportAmount: number;
  finalAmount: number;

  durationMinutes?: number | null;
  appliedHourlyRate?: number | null;
  calculationDetails?: Record<string, unknown> | null;

  createdAt: string;
}

export interface CreatedBooking {
  id: string;
  publicCode: string;
  status: ClientBookingStatus;

  serviceType: string;
  bookingMode: string;
  matchingPreference: string;
  transportPreference?: string;

  preferredCaretakerId?: string | null;

  requestedStartAt: string;
  requestedDurationHours: number;

  serviceLocationId: string;

  careRecipientId?: string | null;
  notes?: string | null;
  activityNames?: string[];

  pricingSnapshotId?: string | null;
  pricingSnapshot?: BookingPricingSnapshot | null;

  quoteExpiresAt?: string | null;
  quoteConfirmedAt?: string | null;
  confirmedAt?: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface CreateBookingResponse {
  success: true;
  message: string;

  data: {
    booking: CreatedBooking;
    matching: unknown;
  };
}

export type LiveBookingQuote = {
  pricingPolicyId: string;
  policyVersion: number;
  currency: string;
  durationMinutes: number;
  billableMinutes: number;
  appliedHourlyRate: number | null;
  baseAmount: number;
  adjustmentsAmount: number;
  finalAmount: number;
  calculationDetails: {
    model?: string;
    durationAmount?: number;
    activities?: {
      count?: number;
      subtotal?: number;
      discountedSubtotal?: number;
      discount?: {
        name?: string;
        amount?: number;
      } | null;
      items?: Array<{
        code?: string;
        name?: string;
        charge?: number;
      }>;
    };
    recipients?: {
      amount?: number;
    };
    schedule?: {
      amount?: number;
    };
    generalDiscounts?: {
      amount?: number;
    };
    transportPending?: boolean;
    clientTransportAmount?: number;
    careAmount?: number;
    clientTotal?: number;
    [key: string]: unknown;
  };
};

export async function getLiveBookingQuote(
  accessToken: string,
  payload: {
    serviceType: ServiceType;
    durationMinutes: number;
    activityNames: string[];
    activitySelections?: Array<{
      code: string;
      quantity: number;
    }>;
    recipientCount: number;
    bookingMode: 'NOW' | 'SOON' | 'SCHEDULED';
    requestedStartAt?: string;
  },
) {
  return request<{
    success: true;
    data: LiveBookingQuote;
  }>(
    '/mobile/pricing/booking-quote',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function createBooking(
  accessToken: string,
  payload: CreateBookingPayload,
) {
  return request<CreateBookingResponse>(
    '/mobile/bookings',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function requoteBooking(
  accessToken: string,
  bookingId: string,
  payload: CreateBookingPayload,
) {
  return request<CreateBookingResponse>(
    `/mobile/bookings/${encodeURIComponent(bookingId)}/quote`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export interface ConfirmBookingResponse {
  success: true;
  message: string;
  data?: {
    bookingId?: string;
    assignmentAttemptId?: string;
    reservationId?: string;
    expiresAt?: string;
    responseWindowSeconds?: number;
    [key: string]: unknown;
  };
}

export async function confirmBooking(
  accessToken: string,
  bookingId: string,
) {
  console.log(
    '[confirm-trace][mobile] sending confirm',
    {
      bookingId,
      path:
        `/mobile/bookings/${bookingId}/confirm`,
    },
  );

  try {
return request<ConfirmBookingResponse>(
    `/mobile/bookings/${encodeURIComponent(
      bookingId,
    )}/confirm`,
    accessToken,
    {
      method: 'POST',
    },
  );
  } catch (error) {
    console.error(
      '[confirm-trace][mobile] confirm failed',
      {
        bookingId,
        error,
      },
    );
    throw error;
  }
}

export async function listNearbyCaretakers(
  accessToken: string,
  params: {
    serviceType: ServiceType;
    latitude: number;
    longitude: number;
  },
) {
  const query = new URLSearchParams({
    serviceType: params.serviceType,
    latitude: String(params.latitude),
    longitude: String(params.longitude),
  });

  return request<{
    success: true;

    data: {
      serviceType: ServiceType;
      count: number;
      caretakers: NearbyCaretaker[];
    };
  }>(
    `/mobile/client/nearby-caretakers?${query.toString()}`,
    accessToken,
  );
}

export async function getBooking(
  accessToken: string,
  bookingId: string,
) {
  return request<{
    success: true;

    data: {
      id: string;
      publicCode: string;

      status: ClientBookingStatus;
      serviceType?: string;
      bookingMode?: string;
      requestedStartAt?: string;
      requestedDurationMinutes?: number;

      serviceLocation?: {
        id: string;
        label?: string | null;
        addressText?: string | null;
        latitude?: number;
        longitude?: number;
      } | null;

      pricingSnapshot?: BookingPricingSnapshot | null;
      quoteExpiresAt?: string | null;
      quoteConfirmedAt?: string | null;
      confirmedAt?: string | null;

      assignments?: Array<{
        id: string;
        caretakerId: string;
        status: string;
        scheduledStartAt: string;
        scheduledEndAt: string;
        callUri?: string | null;
        caretaker?: {
          id: string;
          publicCode: string;
          firstName?: string;
          lastInitial?: string | null;
          profilePhoto?: string | null;
          rating?: number;
          qualification?: string | null;
          callUri?: string | null;
        };
      }>;

      session?: {
        id: string;
        publicCode: string;
        status: string;

        scheduledStartAt: string;

        startedAt?: string | null;
        completedAt?: string | null;
      } | null;
    };
  }>(
    `/mobile/bookings/${encodeURIComponent(
      bookingId,
    )}`,
    accessToken,
  );
}

export interface ClientBooking {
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

  status: ClientBookingStatus;

  requestedStartAt: string;
  requestedDurationHours: number;

  createdAt: string;
  confirmedAt?: string | null;

  quoteExpiresAt?: string | null;
  quoteConfirmedAt?: string | null;
  pricingSnapshot?: BookingPricingSnapshot | null;

  serviceLocation?: {
    id: string;
    label?: string | null;
    addressText: string;
  } | null;

  careRecipient?: {
    id: string;
    firstName: string;
    lastName?: string | null;
  } | null;

  assignments?: Array<{
    id: string;
    caretakerId: string;
    status: string;
    scheduledStartAt: string;
    scheduledEndAt: string;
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
      | 'COMPLETION_CONFIRMED'
      | 'COMPLETED'
      | 'COMPLETED_AUTO'
      | 'CANCELLED';

    scheduledStartAt: string;
    scheduledEndAt: string;

    startedAt?: string | null;
    completedAt?: string | null;
  } | null;
}

export async function listBookings(
  accessToken: string,
) {
  return request<{
    success: true;
    data: ClientBooking[];
  }>(
    '/mobile/bookings',
    accessToken,
  );
}


export async function retryBookingMatching(
  accessToken: string,
  bookingId: string,
) {
  return authenticatedRequest<any>(
    `/mobile/bookings/${bookingId}/retry-matching`,
    {
      method: 'POST',
    },
  );
}


export interface ClientMatchingStatusResponse {
  success: true;
  data: {
    bookingId: string;
    status: ClientBookingStatus;
    stalled: boolean;
    remainingSeconds: number;
    startedAt?: string | null;
    endsAt?: string | null;
    distanceBand?: string | null;
    quoteReason?: string | null;
    requiresRequote?: boolean;
    protectedClientTransportAmount?: number | null;
    actions?: Array<
      | 'RETRY_SEARCH'
      | 'SCHEDULE_INSTEAD'
      | 'CANCEL_BOOKING'
    >;
  };
}

export async function getMatchingStatus(
  accessToken: string,
  bookingId: string,
) {
  return request<ClientMatchingStatusResponse>(
    `/mobile/bookings/${encodeURIComponent(
      bookingId,
    )}/matching-status`,
    accessToken,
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


export interface UpdateUnconfirmedBookingPayload {
  bookingMode?: 'NOW' | 'SOON' | 'SCHEDULED';
  requestedStartAt?: string;
  requestedDurationHours?: number;
  careRecipientId?: string;
  serviceLocationId?: string;
  activityNames?: string[];
  notes?: string;
}

export async function updateUnconfirmedBooking(
  accessToken: string,
  bookingId: string,
  payload: UpdateUnconfirmedBookingPayload,
) {
  return request<CreateBookingResponse>(
    `/mobile/bookings/${encodeURIComponent(bookingId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function cancelBooking(
  accessToken: string,
  bookingId: string,
  reason?: string,
) {
  return request<{
    success: true;
    message: string;
    data: {
      bookingId: string;
      status: 'CANCELLED';
    };
  }>(
    `/mobile/bookings/${encodeURIComponent(bookingId)}/cancel`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        reason: reason?.trim() || undefined,
      }),
    },
  );
}

export async function scheduleBookingInstead(
  accessToken: string,
  bookingId: string,
  requestedStartAt: string,
) {
  return request<{
    success: true;
    message: string;
    data: {
      previousBookingId: string;
      bookingId: string;
      matching?: unknown;
    };
  }>(
    `/mobile/bookings/${encodeURIComponent(bookingId)}/schedule-instead`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requestedStartAt,
      }),
    },
  );
}


export async function getCaretakerCallAction(
  accessToken: string,
  bookingId: string,
) {
  return request<{
    success: true;
    data: {
      dialUri: string;
    };
  }>(
    `/mobile/bookings/${encodeURIComponent(bookingId)}/caretaker-call`,
    accessToken,
  );
}


export async function updateScheduledBooking(
  accessToken: string,
  bookingId: string,
  requestedStartAt: string,
) {
  return authenticatedRequest<any>(
    `/mobile/bookings/${bookingId}/schedule`,
    {
      method: 'PATCH',
      body: JSON.stringify({ requestedStartAt }),
    },
  );
}

export interface ActivePricingPolicy {
  version: number;
  currency: string;
  standardHourlyRate: number;
  minimumBookingMinutes: number;
  effectiveFrom: string;
  effectiveUntil?: string | null;
}

export async function getActivePricingPolicy(
  accessToken: string,
) {
  return request<{
    success: true;
    data: ActivePricingPolicy;
  }>(
    '/mobile/pricing/active',
    accessToken,
  );
}
