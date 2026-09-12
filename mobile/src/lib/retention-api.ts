import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

import type {
  ServiceType,
} from '@/types/booking';

export type FavouriteCaretaker = {
  caretakerId: string;
  publicCode: string;
  firstName: string;
  profilePhoto?: string | null;
  rating: number;
  totalJobs: number;
  yearsOfExperience: number;
  professionalBio?: string | null;
  verificationStatus:
    | 'CARETAKE_APPROVED'
    | 'UNAVAILABLE';
  serviceTypes: ServiceType[];
  favouritedAt: string;
};

export type CareAgainSuggestion = {
  sourceBookingId: string;
  serviceType: ServiceType;
  requestedDurationHours: number;
  completedAt: string;

  careRecipient?: {
    id: string;
    firstName: string;
    lastName?: string | null;
  } | null;

  location?: {
    addressText: string;
    latitude: number;
    longitude: number;
  } | null;

  activities: string[];

  caretaker: {
    id: string;
    publicCode: string;
    firstName: string;
    profilePhoto?: string | null;
    rating: number;
    totalJobs: number;
    yearsOfExperience: number;
    verificationStatus:
      | 'CARETAKE_APPROVED'
      | 'UNAVAILABLE';
  };

  favourite: boolean;
};

export async function listFavouriteCaretakers() {
  return authenticatedRequest<{
    success: true;
    data: FavouriteCaretaker[];
  }>('/mobile/client/favourite-caretakers');
}

export async function favouriteCaretaker(
  caretakerId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: {
      caretakerId: string;
      favouritedAt: string;
    };
  }>(
    `/mobile/client/favourite-caretakers/${encodeURIComponent(
      caretakerId,
    )}`,
    {
      method: 'PUT',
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
    `/mobile/client/favourite-caretakers/${encodeURIComponent(
      caretakerId,
    )}`,
    {
      method: 'DELETE',
    },
  );
}

export async function getCareAgain() {
  return authenticatedRequest<{
    success: true;
    data: CareAgainSuggestion[];
  }>('/mobile/client/care-again');
}
