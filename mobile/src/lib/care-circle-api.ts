import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export type CareCircleInvitationStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'REVOKED';

export interface CareCirclePerson {
  id: string;
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface CareCircleRecipient {
  id: string;
  firstName: string;
  lastName?: string | null;
}

export interface CareCircleMember {
  membershipId?: string | null;
  isOriginalClient: boolean;
  user: CareCirclePerson;
}

export interface CareCircleInvitation {
  id: string;
  status: CareCircleInvitationStatus;
  createdAt: string;
  expiresAt: string;
  inviteeEmail?: string | null;
  inviteePhone?: string | null;
  careRecipient?: CareCircleRecipient;
  invitedByUser?: CareCirclePerson;
  invitedUser?: CareCirclePerson | null;
}

export async function listCareCircleRecipients() {
  return authenticatedRequest<{
    success: true;
    data: CareCircleRecipient[];
  }>('/mobile/care-circle/recipients');
}

export async function listMyCareCircleInvitations() {
  return authenticatedRequest<{
    success: true;
    data: CareCircleInvitation[];
  }>('/mobile/care-circle/invitations');
}

export async function getCareCircle(
  recipientId: string,
) {
  return authenticatedRequest<{
    success: true;
    data: {
      recipient: CareCircleRecipient;
      members: CareCircleMember[];
      pendingInvitations: CareCircleInvitation[];
    };
  }>(
    `/mobile/care-circle/recipients/${encodeURIComponent(
      recipientId,
    )}`,
  );
}

export async function inviteCareCircleMember(
  recipientId: string,
  input: {
    inviteeEmail?: string;
    inviteePhone?: string;
  },
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: CareCircleInvitation;
  }>(
    `/mobile/care-circle/recipients/${encodeURIComponent(
      recipientId,
    )}/invitations`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function acceptCareCircleInvitation(
  invitationId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: unknown;
  }>(
    `/mobile/care-circle/invitations/${encodeURIComponent(
      invitationId,
    )}/accept`,
    { method: 'POST' },
  );
}

export async function declineCareCircleInvitation(
  invitationId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
  }>(
    `/mobile/care-circle/invitations/${encodeURIComponent(
      invitationId,
    )}/decline`,
    { method: 'POST' },
  );
}

export async function revokeCareCircleInvitation(
  invitationId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
  }>(
    `/mobile/care-circle/invitations/${encodeURIComponent(
      invitationId,
    )}/revoke`,
    { method: 'POST' },
  );
}

export async function removeCareCircleMember(
  recipientId: string,
  membershipId: string,
) {
  return authenticatedRequest<{
    success: true;
    message: string;
  }>(
    `/mobile/care-circle/recipients/${encodeURIComponent(
      recipientId,
    )}/members/${encodeURIComponent(
      membershipId,
    )}`,
    { method: 'DELETE' },
  );
}
