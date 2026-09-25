import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

import type {
  ServiceType,
} from '@/types/booking';

export type CareAgainSuggestion = {
  bookingId: string;
  completedAt: string;
  serviceType: ServiceType;
  requestedDurationMinutes: number;

  careRecipient?: {
    id: string;
    firstName: string;
    lastName?: string | null;
  } | null;

  caretaker?: {
    id: string;
    publicCode: string;
    firstName: string;
    lastInitial?: string | null;
    profilePhoto?: string | null;
    rating: number;
    totalJobs: number;
    isFavourite: boolean;
  } | null;

  activities: Array<{
    title: string;
    description?: string | null;
  }>;
};

export type CareAgainPrefill = {
  sourceBookingId: string;
  careRecipientId: string;
  serviceType: ServiceType;
  requestedDurationMinutes: number;
  preferredCaretakerId:
    | string
    | null;

  location: {
    label?: string | null;
    addressText: string;
    city?: string | null;
    district?: string | null;
    region?: string | null;
    country: string;
    latitude: number;
    longitude: number;
    providerPlaceId?:
      | string
      | null;
  };

  activities: Array<{
    title: string;
    description?: string | null;
  }>;
};

export async function listCareAgainSuggestions() {
  return authenticatedRequest<{
    success: true;
    data: CareAgainSuggestion[];
  }>(
    '/mobile/care-circle/care-again',
  );
}

export async function getCareAgainPrefill(
  bookingId: string,
) {
  return authenticatedRequest<{
    success: true;
    data: CareAgainPrefill;
  }>(
    `/mobile/care-circle/bookings/${encodeURIComponent(
      bookingId,
    )}/book-again`,
  );
}

export type FavouriteCaretaker = {
  caretakerId: string;
  publicCode: string;
  firstName: string;
  profilePhoto?: string | null;
  rating: number;
  totalJobs: number;
  yearsOfExperience?: number | null;
  professionalBio?: string | null;
  verificationStatus:
    | 'CARETAKE_APPROVED'
    | 'UNAVAILABLE'
    | string;
  serviceTypes: ServiceType[];
  favouritedAt: string;
};

export async function listFavouriteCaretakers() {
  return authenticatedRequest<{
    success: true;
    data: FavouriteCaretaker[];
  }>(
    '/mobile/care-circle/favourites',
  );
}

export async function favouriteCaretaker(
  caretakerId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: unknown;
  }>(
    `/mobile/care-circle/favourites/${encodeURIComponent(
      caretakerId,
    )}`,
    {
      method: 'POST',
    },
  );
}

export async function removeFavouriteCaretaker(
  caretakerId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
  }>(
    `/mobile/care-circle/favourites/${encodeURIComponent(
      caretakerId,
    )}`,
    {
      method: 'DELETE',
    },
  );
}
