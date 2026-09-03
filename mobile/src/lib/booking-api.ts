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

export type ClientBookingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'MATCHING'
  | 'AWAITING_CLIENT_CONFIRMATION'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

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
  requestedDurationMinutes: number;

  serviceLocationId: string;

  careRecipientId?: string | null;
  specialInstructions?: string | null;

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
  return request<ConfirmBookingResponse>(
    `/mobile/bookings/${encodeURIComponent(
      bookingId,
    )}/confirm`,
    accessToken,
    {
      method: 'POST',
    },
  );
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
  requestedDurationMinutes: number;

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
