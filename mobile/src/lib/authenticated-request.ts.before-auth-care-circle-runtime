import {
  clearSession,
  loadSession,
  saveSession,
} from '@/lib/auth-storage';

import type {
  MobileSession,
} from '@/types/auth';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL;

type RefreshResponse = {
  success: true;
  data: {
    accessToken: string;
    refreshToken: string;
    tokenType?: string;
    expiresIn?: number;
  };
};

let refreshPromise:
  Promise<MobileSession | null> | null =
  null;

export class AuthenticatedRequestError extends Error {
  status: number;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message);
    this.name =
      'AuthenticatedRequestError';
    this.status = status;
    this.details = details;
  }
}

async function parseResponse(
  response: Response,
): Promise<any> {
  const text =
    await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return {
      message: text,
    };
  }
}

function errorMessage(
  body: any,
  status: number,
) {
  const raw =
    body?.message?.message ??
    body?.message ??
    body?.error;

  if (Array.isArray(raw)) {
    return raw.join(', ');
  }

  if (
    typeof raw === 'string' &&
    raw.trim()
  ) {
    return raw;
  }

  if (status === 401) {
    return 'Your session has expired. Please sign in again.';
  }

  if (status === 403) {
    return 'You do not have permission to do that.';
  }

  return `Request failed with ${status}`;
}

function buildHeaders(
  init: RequestInit,
  accessToken?: string,
) {
  const headers =
    new Headers(init.headers);

  if (!headers.has('Accept')) {
    headers.set(
      'Accept',
      'application/json',
    );
  }

  if (
    init.body &&
    !headers.has('Content-Type')
  ) {
    headers.set(
      'Content-Type',
      'application/json',
    );
  }

  if (accessToken) {
    headers.set(
      'Authorization',
      `Bearer ${accessToken}`,
    );
  }

  return headers;
}

async function send(
  path: string,
  init: RequestInit,
  accessToken?: string,
) {
  if (!API_BASE_URL) {
    throw new AuthenticatedRequestError(
      'The mobile API URL is not configured.',
      0,
    );
  }

  try {
    return await fetch(
      `${API_BASE_URL}${path}`,
      {
        ...init,
        headers:
          buildHeaders(
            init,
            accessToken,
          ),
      },
    );
  } catch {
    throw new AuthenticatedRequestError(
      'Could not reach CareTake. Check your internet connection and try again.',
      0,
    );
  }
}

async function rotateSession():
  Promise<MobileSession | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise =
    (async () => {
      const session =
        await loadSession();

      if (!session?.refreshToken) {
        await clearSession();
        return null;
      }

      if (!API_BASE_URL) {
        return null;
      }

      try {
        const response =
          await fetch(
            `${API_BASE_URL}/auth/refresh`,
            {
              method: 'POST',
              headers: {
                Accept:
                  'application/json',
                'Content-Type':
                  'application/json',
              },
              body:
                JSON.stringify({
                  refreshToken:
                    session.refreshToken,
                }),
            },
          );

        const body =
          (await parseResponse(
            response,
          )) as RefreshResponse | null;

        if (
          !response.ok ||
          !body?.success ||
          !body.data?.accessToken ||
          !body.data?.refreshToken
        ) {
          await clearSession();
          return null;
        }

        const expiresIn =
          typeof body.data.expiresIn ===
          'number'
            ? body.data.expiresIn
            : 900;

        const next: MobileSession = {
          ...session,
          accessToken:
            body.data.accessToken,
          refreshToken:
            body.data.refreshToken,
          tokenType:
            body.data.tokenType ??
            session.tokenType,
          expiresAt:
            Date.now() +
            expiresIn * 1000,
        };

        await saveSession(next);

        return next;
      } catch {
        /*
         * A network error during refresh is not proof the
         * refresh token is invalid. Keep the stored session
         * so the user can retry when connectivity returns.
         */
        return null;
      } finally {
        refreshPromise = null;
      }
    })();

  return refreshPromise;
}

export async function authenticatedRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let session =
    await loadSession();

  if (!session?.accessToken) {
    throw new AuthenticatedRequestError(
      'Your session has expired. Please sign in again.',
      401,
    );
  }

  /*
   * Proactively rotate a token that is already expired or
   * within 30 seconds of expiry. This avoids unnecessary 401s
   * on foreground resume.
   */
  if (
    session.expiresAt <=
    Date.now() + 30_000
  ) {
    const refreshed =
      await rotateSession();

    if (refreshed) {
      session = refreshed;
    }
  }

  let response =
    await send(
      path,
      init,
      session.accessToken,
    );

  /*
   * The server remains authoritative. If the access token
   * expires between the local expiry check and the request,
   * rotate exactly once then replay the original request.
   *
   * Multiple concurrent 401s share refreshPromise, preventing
   * refresh-token rotation races.
   */
  if (
    response.status === 401 &&
    path !== '/auth/refresh'
  ) {
    const refreshed =
      await rotateSession();

    if (refreshed?.accessToken) {
      response =
        await send(
          path,
          init,
          refreshed.accessToken,
        );
    } else {
      const existing =
        await loadSession();

      if (!existing) {
        throw new AuthenticatedRequestError(
          'Your session has expired. Please sign in again.',
          401,
        );
      }
    }
  }

  const body =
    await parseResponse(response);

  if (!response.ok) {
    /*
     * A second 401 after a successful rotation means the
     * authenticated session is no longer usable.
     */
    if (response.status === 401) {
      await clearSession();
    }

    throw new AuthenticatedRequestError(
      errorMessage(
        body,
        response.status,
      ),
      response.status,
      body,
    );
  }

  return body as T;
}
