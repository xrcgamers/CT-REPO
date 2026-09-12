import { ApiError } from '@/lib/api';

export type Coordinate = { latitude: number; longitude: number };
export type PlaceSuggestion = { placeId: string; text: string };

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;

async function post<T>(path: string, accessToken: string, body: unknown): Promise<T> {
  if (!API_BASE_URL) throw new ApiError('The mobile API URL is not configured.', 0);
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(payload?.message ?? 'Location service request failed.', response.status, payload);
  }
  return payload as T;
}

export function createPlacesSessionToken() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

export async function autocompletePlaces(accessToken: string, input: string, sessionToken: string, bias?: Coordinate | null): Promise<PlaceSuggestion[]> {
  const response = await post<{ success: true; data: PlaceSuggestion[] }>(
    '/mobile/client/location-search/autocomplete',
    accessToken,
    { input: input.trim(), sessionToken, ...(bias ? { latitude: bias.latitude, longitude: bias.longitude } : {}) },
  );
  return response.data;
}

export async function resolvePlace(accessToken: string, placeId: string, sessionToken: string) {
  const response = await post<{ success: true; data: { placeId: string; address: string; latitude: number; longitude: number } }>(
    '/mobile/client/location-search/resolve',
    accessToken,
    { placeId, sessionToken },
  );
  return response.data;
}

export async function reverseGeocode(accessToken: string, coordinate: Coordinate) {
  const response = await post<{ success: true; data: Coordinate & { address: string; placeId?: string | null } }>(
    '/mobile/client/location-search/reverse-geocode',
    accessToken,
    coordinate,
  );
  return response.data;
}
