'use client';

import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '@/lib/auth';
import type { StaffSession } from '@/types/staff';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  'http://localhost:3000/api/v1';

type RefreshResponse = {
  success: true;
  data: {
    accessToken: string;
    refreshToken: string;
    tokenType?: string;
    expiresIn?: number;
  };
};

let refreshPromise: Promise<StaffSession | null> | null =
  null;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
  }
}

function redirectToLogin() {
  clearStaffSession();

  if (
    typeof window !== 'undefined' &&
    window.location.pathname !== '/login'
  ) {
    window.location.href = '/login';
  }
}

async function parseResponse(
  response: Response,
): Promise<any> {
  const text = await response.text();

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
): string {
  return Array.isArray(body?.message)
    ? body.message.join(', ')
    : body?.message?.message ??
        body?.message ??
        body?.error ??
        `Request failed with ${status}`;
}

async function refreshStaffSession(): Promise<StaffSession | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const session = getStaffSession();

    if (!session?.refreshToken) {
      return null;
    }

    try {
      const response = await fetch(
        `${API_BASE}/auth/refresh`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            refreshToken: session.refreshToken,
          }),
          cache: 'no-store',
        },
      );

      if (!response.ok) {
        return null;
      }

      const body =
        (await parseResponse(
          response,
        )) as RefreshResponse | null;

      if (
        !body?.success ||
        !body.data?.accessToken ||
        !body.data?.refreshToken
      ) {
        return null;
      }

      const updated: StaffSession = {
        ...session,
        accessToken:
          body.data.accessToken,
        refreshToken:
          body.data.refreshToken,
      };

      /*
       * Keep optional token metadata in sync when the
       * StaffSession type contains these fields.
       */
      if ('tokenType' in session && body.data.tokenType) {
        (updated as StaffSession & {
          tokenType?: string;
        }).tokenType = body.data.tokenType;
      }

      if (
        'expiresIn' in session &&
        typeof body.data.expiresIn === 'number'
      ) {
        (updated as StaffSession & {
          expiresIn?: number;
        }).expiresIn = body.data.expiresIn;
      }

      saveStaffSession(updated);

      return updated;
    } catch {
      /*
       * Network failures should not immediately destroy
       * the local session. The caller will surface the
       * original request failure instead.
       */
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function sendRequest(
  path: string,
  init: RequestInit,
  accessToken?: string,
): Promise<Response> {
  const headers = new Headers(init.headers);

  if (init.body && !headers.has('Content-Type')) {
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

  return fetch(
    `${API_BASE}${path}`,
    {
      ...init,
      headers,
      cache: 'no-store',
    },
  );
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const session = getStaffSession();

  let response = await sendRequest(
    path,
    init,
    session?.accessToken,
  );

  /*
   * An authenticated 401 normally means the short-lived
   * access token has expired. Rotate the refresh token,
   * save the new pair, then retry the original request once.
   */
  if (
    response.status === 401 &&
    session?.accessToken &&
    session.refreshToken &&
    path !== '/auth/refresh'
  ) {
    const refreshed =
      await refreshStaffSession();

    if (refreshed?.accessToken) {
      response = await sendRequest(
        path,
        init,
        refreshed.accessToken,
      );

      /*
       * The retry is intentionally one-shot. A second 401
       * means the authenticated session is no longer valid.
       */
      if (response.status === 401) {
        redirectToLogin();
      }
    } else {
      redirectToLogin();
    }
  }

  const body = await parseResponse(response);

  if (!response.ok) {
    /*
     * Do not clear login/MFA attempts where no authenticated
     * staff session exists. For authenticated 401s, cleanup
     * has already happened above.
     */
    if (
      response.status === 401 &&
      getStaffSession()?.accessToken
    ) {
      redirectToLogin();
    }

    throw new ApiError(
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

export async function postJson<T>(
  path: string,
  body: unknown,
) {
  return apiFetch<T>(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function patchJson<T>(
  path: string,
  body: unknown,
) {
  return apiFetch<T>(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function getJson<T>(
  path: string,
) {
  return apiFetch<T>(path, {
    method: 'GET',
  });
}

export async function deleteJson<T = any>(
  path: string,
) {
  return apiFetch<T>(path, {
    method: 'DELETE',
  });
}

