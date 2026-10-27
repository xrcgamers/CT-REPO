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
  publicCode: string,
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
          method:
            'POST',

          headers: {
            Accept:
              'application/json',

            'Content-Type':
              'application/json',
          },

          body:
            JSON.stringify({
              publicCode:
                publicCode
                  .trim()
                  .toUpperCase(),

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

export async function startPasswordRecovery(identifier: string): Promise<{ recoveryId: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/password-recovery/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: identifier.trim() }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.message ?? 'Could not start password recovery.');
  return body;
}

export async function verifyPasswordRecovery(recoveryId: string, code: string): Promise<{ resetToken: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/password-recovery/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recoveryId, code: code.trim() }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.message ?? 'Could not verify recovery code.');
  return body;
}

export async function resetPassword(resetToken: string, newPassword: string): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/password-recovery/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resetToken, newPassword }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.message ?? 'Could not reset password.');
  return body;
}
