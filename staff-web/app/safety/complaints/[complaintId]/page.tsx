'use client';

import { useParams } from 'next/navigation';

import {
  ComplaintActions,
} from '@/components/operations/safety-actions';
import {
  DataState,
} from '@/components/data-state';
import {
  StaffShell,
} from '@/components/staff-shell';
import {
  StatusBadge,
} from '@/components/status-badge';
import {
  useApiData,
} from '@/components/use-api-data';
import type {
  ApiEnvelope,
} from '@/types/staff';

type Complaint = {
  id: string;
  status: string;
  subject?: string;
  category?: string;
  description?: string;
  resolution?: string;
  createdAt: string;
};

export default function ComplaintPage() {
  const params = useParams<{
    complaintId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<Complaint>
    >(
      `/staff/complaints/${params.complaintId}`,
    );

  const item = hook.data?.data;

  return (
    <StaffShell
      title="Complaint review"
      subtitle="Formal complaint handling with audited staff decisions."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {item && (
          <section className="panel stack">
            <StatusBadge
              value={item.status}
            />
            <h2>
              {item.subject ??
                item.category ??
                'Complaint'}
            </h2>
            <p>
              {item.description ??
                'No description'}
            </p>
            <ComplaintActions
              complaintId={item.id}
              onChanged={hook.reload}
            />
          </section>
        )}
      </DataState>
    </StaffShell>
  );
}
