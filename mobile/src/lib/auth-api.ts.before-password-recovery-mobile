import { ApiError } from '@/lib/api';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL;

type ActivationResponse = {
  success?: boolean;
  data?: unknown;
  message?: string;
};

async function parseJsonSafe(
  response: Response,
) {
  const text =
    await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function activateCaretaker(
  activationId: string,
  code: string,
  password: string,
) {
  if (!API_BASE_URL) {
    throw new ApiError(
      'The mobile API URL is not configured.',
      0,
    );
  }

  let response: Response;

  try {
    response =
      await fetch(
        `${API_BASE_URL}/auth/caretaker/activate`,
        {
          method: 'POST',

          headers: {
            Accept:
              'application/json',

            'Content-Type':
              'application/json',
          },

          body: JSON.stringify({
            activationId:
              activationId.trim(),

            code:
              code.trim(),

            password,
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
    const raw =
      body?.message;

    const message =
      Array.isArray(raw)
        ? raw[0]
        : raw;

    throw new ApiError(
      message ||
        'Caretaker activation failed.',
      response.status,
      body,
    );
  }

  return body as ActivationResponse;
}