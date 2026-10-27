import {
  ApiError,
} from '@/lib/api';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  'http://localhost:3000/api/v1';

async function parseJsonSafe(
  response: Response,
) {
  const text =
    await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return {
      message: text,
    };
  }
}

function messageFrom(
  body: any,
  fallback: string,
) {
  const raw =
    body?.message?.message ??
    body?.message ??
    body?.error;

  if (Array.isArray(raw)) {
    return raw.join(', ');
  }

  return typeof raw === 'string'
    ? raw
    : fallback;
}

export type StartClientRegistrationInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  termsAccepted: true;
  privacyAccepted: true;
};

export async function startClientRegistration(
  input: StartClientRegistrationInput,
) {
  let response: Response;

  try {
    response =
      await fetch(
        `${API_BASE_URL}/auth/client-registration/start`,
        {
          method: 'POST',
          headers: {
            Accept:
              'application/json',
            'Content-Type':
              'application/json',
          },
          body:
            JSON.stringify(input),
        },
      );
  } catch {
    throw new ApiError(
      'Could not reach CareTake. Check your connection and try again.',
      0,
    );
  }

  const body =
    await parseJsonSafe(
      response,
    );

  if (!response.ok) {
    throw new ApiError(
      messageFrom(
        body,
        'Could not start registration.',
      ),
      response.status,
      body,
    );
  }

  return body as {
    success: boolean;
    message?: string;
    data: {
      registrationId: string;
      expiresAt?: string;
      resendAfterSeconds?: number;
      developmentCode?: string;
    };
  };
}

export async function verifyClientRegistration(
  registrationId: string,
  code: string,
) {
  let response: Response;

  try {
    response =
      await fetch(
        `${API_BASE_URL}/auth/client-registration/verify`,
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
              registrationId,
              code:
                code.trim(),
            }),
        },
      );
  } catch {
    throw new ApiError(
      'Could not reach CareTake. Check your connection and try again.',
      0,
    );
  }

  const body =
    await parseJsonSafe(
      response,
    );

  if (!response.ok) {
    throw new ApiError(
      messageFrom(
        body,
        'The verification code could not be confirmed.',
      ),
      response.status,
      body,
    );
  }

  return body;
}
