import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export function startPhonePasswordChange() {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: {
      expiresAt?: string;
      resendAfterSeconds?: number;
    };
  }>(
    '/auth/password-change/send-code',
    {
      method: 'POST',
    },
  );
}

export function verifyPhonePasswordChange(
  code: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: {
      changeToken: string;
      expiresInSeconds: number;
    };
  }>(
    '/auth/password-change/verify-code',
    {
      method: 'POST',
      body: JSON.stringify({
        code,
      }),
    },
  );
}

export function completePhonePasswordChange(
  changeToken: string,
  newPassword: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
  }>(
    '/auth/password-change/complete',
    {
      method: 'POST',
      body: JSON.stringify({
        changeToken,
        newPassword,
      }),
    },
  );
}
