import { request } from '@/lib/api';

export type AppNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: unknown;
  referenceType?: string | null;
  referenceId?: string | null;
  actionRequired?: boolean;
  readAt?: string | null;
  createdAt: string;
};

function auth(accessToken: string) {
  return {
    Authorization: `Bearer ${accessToken}`,
  };
}

export async function listNotifications(accessToken: string) {
  return request<{ unread: number; notifications: AppNotification[] }>(
    '/mobile/notifications',
    { headers: auth(accessToken) },
  );
}

export async function markNotificationRead(accessToken: string, notificationId: string) {
  return request<AppNotification>(
    `/mobile/notifications/${notificationId}/read`,
    {
      method: 'PATCH',
      headers: auth(accessToken),
    },
  );
}

export async function markAllNotificationsRead(accessToken: string) {
  return request<{ markedRead: number }>(
    '/mobile/notifications/read-all',
    {
      method: 'PATCH',
      headers: auth(accessToken),
    },
  );
}
