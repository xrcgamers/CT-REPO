import { authenticatedRequest } from '@/lib/authenticated-request';

export interface CaretakerLocationPayload {
  latitude: number;
  longitude: number;

  accuracyMeters?: number;
  capturedAt?: string;
}

export interface CurrentCaretakerLocation {
  latitude: number | string;
  longitude: number | string;

  accuracyMeters?:
    | number
    | string
    | null;

  capturedAt?: string | null;
  currentLocationAt?: string | null;
}

async function request<T>(
  path: string,
  _accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  return authenticatedRequest<T>(path, init);
}

export async function updateCaretakerLocation(
  accessToken: string,
  payload: CaretakerLocationPayload,
) {
  return request<{
    success: true;
    message?: string;
    data?: unknown;
  }>(
    '/mobile/caretaker/location',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function getCurrentCaretakerLocation(
  accessToken: string,
) {
  return request<{
    success: true;

    data:
      | CurrentCaretakerLocation
      | null;
  }>(
    '/mobile/caretaker/location/current',
    accessToken,
  );
}