import { ApiError } from '@/lib/api';
import {
  clearSession,
  loadSession,
  saveSession,
} from '@/lib/auth-storage';

import type { MobileSession } from '@/types/auth';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL;

/**
 * Only one refresh may run at a time.
 *
 * This is important because polling screens may all receive
 * a 401 at the same moment.
 */
let refreshPromise: Promise<MobileSession | null> | null = null;

async function parseResponse(response: Response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractMessage(
  body: any,
  fallback: string,
) {
  const raw = body?.message;

  if (Array.isArray(raw)) {
    return raw[0] || fallback;
  }

  if (
    typeof raw === 'string' &&
    raw.trim()
  ) {
    return raw;
  }

  return fallback;
}

async function performRefresh(): Promise<MobileSession | null> {
  const current =
    await loadSession();

  if (
    !current?.refreshToken ||
    !API_BASE_URL
  ) {
    await clearSession();
    return null;
  }

  try {
    const response =
      await fetch(
        `${API_BASE_URL}/auth/refresh`,
        {
          method: 'POST',

          headers: {
            Accept: 'application/json',
            'Content-Type':
              'application/json',
          },

          body: JSON.stringify({
            refreshToken:
              current.refreshToken,
          }),
        },
      );

    const body =
      await parseResponse(response);

    if (!response.ok) {
      await clearSession();
      return null;
    }

    const data =
      body?.data;

    if (
      !data?.accessToken ||
      !data?.refreshToken ||
      typeof data?.expiresIn !==
        'number'
    ) {
      await clearSession();
      return null;
    }

    const next: MobileSession = {
      ...current,

      accessToken:
        data.accessToken,

      refreshToken:
        data.refreshToken,

      tokenType:
        data.tokenType ??
        current.tokenType,

      expiresAt:
        Date.now() +
        data.expiresIn * 1000,
    };

    await saveSession(next);

    return next;
  } catch {
    /*
     * A network failure is not the same as an invalid
     * refresh token.
     *
     * Keep the session so temporary connectivity issues
     * don't force the user to log in again.
     */
    return null;
  }
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise =
      performRefresh().finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

async function execute(
  path: string,
  accessToken: string,
  init: RequestInit,
) {
  if (!API_BASE_URL) {
    throw new ApiError(
      'The mobile API URL is not configured.',
      0,
    );
  }

  return fetch(
    `${API_BASE_URL}${path}`,
    {
      ...init,

      headers: {
        Accept:
          'application/json',

        ...(init.body
          ? {
              'Content-Type':
                'application/json',
            }
          : {}),

        ...(init.headers ?? {}),

        Authorization:
          `Bearer ${accessToken}`,
      },
    },
  );
}

/**
 * Authenticated Caretake mobile request.
 *
 * - Always uses the latest stored access token.
 * - Refreshes automatically after a 401.
 * - Only one refresh request may run concurrently.
 * - Retries the original API call once.
 * - Throws after a second 401.
 *
 * The existing accessToken argument used by API helper
 * functions can remain for now, but should NOT be used.
 */
export async function authenticatedRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let current =
    await loadSession();

  if (!current?.accessToken) {
    throw new ApiError(
      'Your session has expired. Please sign in again.',
      401,
    );
  }

  let response: Response;

  try {
    response =
      await execute(
        path,
        current.accessToken,
        init,
      );
  } catch {
    throw new ApiError(
      'Could not reach Caretake. Check your connection and try again.',
      0,
    );
  }

  /*
   * Normal success or non-auth error.
   */
  if (response.status !== 401) {
    const body =
      await parseResponse(response);

    if (!response.ok) {
      throw new ApiError(
        extractMessage(
          body,
          'The request could not be completed.',
        ),
        response.status,
        body,
      );
    }

    return body as T;
  }

  /*
   * Access token rejected.
   *
   * One shared refresh operation will service every
   * request that failed at approximately the same time.
   */
  current =
    await refreshAccessToken();

  if (!current?.accessToken) {
    throw new ApiError(
      'Your session has expired. Please sign in again.',
      401,
    );
  }

  /*
   * Retry exactly once with the new token.
   */
  try {
    response =
      await execute(
        path,
        current.accessToken,
        init,
      );
  } catch {
    throw new ApiError(
      'Could not reach Caretake. Check your connection and try again.',
      0,
    );
  }

  const retryBody =
    await parseResponse(response);

  if (!response.ok) {
    if (
      response.status === 401
    ) {
      await clearSession();
    }

    throw new ApiError(
      extractMessage(
        retryBody,
        response.status === 401
          ? 'Your session has expired. Please sign in again.'
          : 'The request could not be completed.',
      ),
      response.status,
      retryBody,
    );
  }

  return retryBody as T;
}