import type {
  AuthUser,
  LoginResponse,
  MobileSession,
  ProfileResponse,
  RefreshResponse,
} from '@/types/auth';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
  console.warn(
    'EXPO_PUBLIC_API_BASE_URL is not configured. Example: http://localhost:3000/api/v1',
  );
}

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function parseJsonSafe(response: Response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      'The mobile API URL is not configured.',
      0,
    );
  }

  let response: Response;

  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(init.headers ?? {}),
        },
      },
    );
  } catch {
    throw new ApiError(
      'Could not reach Caretake. Check your internet connection and try again.',
      0,
    );
  }

  const body =
    await parseJsonSafe(response);

  if (!response.ok) {
    const backendMessage =
      body &&
      typeof body === 'object' &&
      'message' in body
        ? (
            body as {
              message?: string | string[];
            }
          ).message
        : undefined;

    const message =
      Array.isArray(backendMessage)
        ? backendMessage[0]
        : backendMessage;

    throw new ApiError(
      message ||
        'Something went wrong. Please try again.',
      response.status,
      body,
    );
  }

  return body as T;
}

export async function loginRequest(
  identifier: string,
  password: string,
): Promise<LoginResponse> {
  return request<LoginResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({
        identifier,
        password,
      }),
    },
  );
}

export async function refreshRequest(
  refreshToken: string,
): Promise<RefreshResponse> {
  return request<RefreshResponse>(
    '/auth/refresh',
    {
      method: 'POST',
      body: JSON.stringify({
        refreshToken,
      }),
    },
  );
}

export async function profileRequest(
  accessToken: string,
): Promise<ProfileResponse> {
  return request<ProfileResponse>(
    '/auth/me',
    {
      headers: {
        Authorization:
          `Bearer ${accessToken}`,
      },
    },
  );
}

export interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export async function updateProfileRequest(
  accessToken: string,
  input: UpdateProfileInput,
): Promise<{
  success: true;
  message: string;
  data: AuthUser;
}> {
  return request('/auth/me', {
    method: 'PATCH',
    headers: {
      Authorization:
        `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
}

export async function sendPhoneVerificationRequest(
  accessToken: string,
): Promise<{
  success: true;
  message: string;
  data: {
    phoneVerified?: boolean;
    destination?: string;
    expiresAt?: string;
    resendAfterSeconds?: number;
  };
}> {
  return request(
    '/auth/phone-verification/send',
    {
      method: 'POST',
      headers: {
        Authorization:
          `Bearer ${accessToken}`,
      },
    },
  );
}

export async function verifyPhoneRequest(
  accessToken: string,
  code: string,
): Promise<{
  success: true;
  message: string;
  data: AuthUser | {
    phoneVerified: true;
  };
}> {
  return request(
    '/auth/phone-verification/verify',
    {
      method: 'POST',
      headers: {
        Authorization:
          `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        code,
      }),
    },
  );
}

export async function logoutRequest(
  accessToken: string,
): Promise<void> {
  await request('/auth/logout', {
    method: 'POST',
    headers: {
      Authorization:
        `Bearer ${accessToken}`,
    },
  });
}

export function sessionFromLogin(
  response: LoginResponse,
): MobileSession {
  return {
    user: response.data.user,
    accessToken:
      response.data.accessToken,
    refreshToken:
      response.data.refreshToken,
    tokenType:
      response.data.tokenType,
    expiresAt:
      Date.now() +
      response.data.expiresIn *
        1000,
  };
}

export interface RegisterClientInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;
  termsAccepted: true;
  privacyAccepted: true;
}

export async function registerClient(
  input: RegisterClientInput,
) {
  return request<{
    success: true;
    message: string;
    data: {
      user: {
        id: string;
        role: 'CLIENT';
        email: string;
        phone?: string | null;
        firstName: string;
        lastName: string;
      };
    };
  }>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}
