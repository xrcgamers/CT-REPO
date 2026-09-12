import { authenticatedRequest } from '@/lib/authenticated-request';

export type ServiceActivityTemplate = {
  id: string;
  serviceType: string;
  title: string;
  description?: string | null;
  sortOrder: number;
};

export async function listClientActivityTemplates(serviceType: string) {
  return authenticatedRequest<{
    success: true;
    data: ServiceActivityTemplate[];
  }>(
    `/mobile/client/activity-templates?serviceType=${encodeURIComponent(serviceType)}`,
  );
}
