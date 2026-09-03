'use client';

import { useParams } from 'next/navigation';

import {
  IncidentActions,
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

type Incident = {
  id: string;
  status: string;
  severity: string;
  category?: string;
  description?: string;
  resolution?: string;
  createdAt: string;
};

export default function IncidentPage() {
  const params = useParams<{
    incidentId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<Incident>
    >(
      `/staff/incidents/${params.incidentId}`,
    );

  const item = hook.data?.data;

  return (
    <StaffShell
      title="Incident review"
      subtitle="Safety incident triage and resolution."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {item && (
          <section className="panel stack">
            <div className="action-row">
              <StatusBadge
                value={item.severity}
              />
              <StatusBadge
                value={item.status}
              />
            </div>
            <h2>
              {item.category ??
                'Incident'}
            </h2>
            <p>
              {item.description ??
                'No description'}
            </p>
            <IncidentActions
              incidentId={item.id}
              onChanged={hook.reload}
            />
          </section>
        )}
      </DataState>
    </StaffShell>
  );
}
