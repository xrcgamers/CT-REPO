import { authenticatedRequest } from '@/lib/authenticated-request';

export type CaretakerAvailabilityStatus =
  | 'AVAILABLE'
  | 'OFFLINE'
  | 'BUSY'
  | 'ON_JOB'
  | 'TEMPORARILY_UNAVAILABLE';

export interface CaretakerAvailabilityResponse {
  success: true;
  message?: string;
  data: {
    availabilityStatus: CaretakerAvailabilityStatus;
    available: boolean;
    currentLocationAt?: string | null;
    currentLocationAccuracy?: number | null;
  };
}

export function getCaretakerAvailability(
  _accessToken: string,
) {
  return authenticatedRequest<CaretakerAvailabilityResponse>(
    '/mobile/caretaker/availability',
  );
}

export function updateCaretakerAvailability(
  _accessToken: string,
  available: boolean,
) {
  return authenticatedRequest<CaretakerAvailabilityResponse>(
    '/mobile/caretaker/availability',
    {
      method: 'PUT',
      body: JSON.stringify({ available }),
    },
  );
}
