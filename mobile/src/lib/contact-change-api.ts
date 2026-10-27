
import { authenticatedRequest } from '@/lib/authenticated-request';

export function startContactChange(channel: 'PHONE' | 'EMAIL', value: string) {
  return authenticatedRequest<{ success: true; message: string; data: { challengeId: string; expiresAt: string; resendAfterSeconds: number } }>('/auth/contact-change/start', {
    method: 'POST', body: JSON.stringify({ channel, value }),
  });
}

export function verifyContactChange(challengeId: string, code: string) {
  return authenticatedRequest<{ success: true; message: string; data: any }>('/auth/contact-change/verify', {
    method: 'POST', body: JSON.stringify({ challengeId, code }),
  });
}
