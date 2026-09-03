'use client';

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
  category?: string;
  subject?: string;
  createdAt: string;
};

type Incident = {
  id: string;
  status: string;
  severity: string;
  category?: string;
  description?: string;
  createdAt: string;
};

export default function SafetyPage() {
  const complaints =
    useApiData<ApiEnvelope<Complaint[]>>(
      '/staff/complaints?limit=50',
    );
  const incidents =
    useApiData<ApiEnvelope<Incident[]>>(
      '/staff/incidents?limit=50',
    );

  const complaintRows =
    complaints.data?.data ?? [];
  const incidentRows =
    incidents.data?.data ?? [];

  return (
    <StaffShell
      title="Safety & support"
      subtitle="Formal complaints and operational incidents requiring review."
    >
      <div className="split-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Complaints</h2>
            <span className="count-pill">
              {complaintRows.length}
            </span>
          </div>

          <DataState
            loading={complaints.loading}
            error={complaints.error}
            empty={
              !complaints.loading &&
              complaintRows.length === 0
            }
          >
            <div className="queue-list">
              {complaintRows.map((row) => (
                <div
                  className="queue-row"
                  key={row.id}
                >
                  <div>
                    <strong>
                      {row.subject ??
                        row.category ??
                        'Complaint'}
                    </strong>
                    <small>{row.id}</small>
                  </div>
                  <StatusBadge
                    value={row.status}
                  />
                </div>
              ))}
            </div>
          </DataState>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Incidents</h2>
            <span className="count-pill">
              {incidentRows.length}
            </span>
          </div>

          <DataState
            loading={incidents.loading}
            error={incidents.error}
            empty={
              !incidents.loading &&
              incidentRows.length === 0
            }
          >
            <div className="queue-list">
              {incidentRows.map((row) => (
                <div
                  className="queue-row"
                  key={row.id}
                >
                  <div>
                    <strong>
                      {row.category ??
                        'Incident'}
                    </strong>
                    <small>{row.id}</small>
                  </div>
                  <StatusBadge
                    value={row.severity}
                  />
                  <StatusBadge
                    value={row.status}
                  />
                </div>
              ))}
            </div>
          </DataState>
        </section>
      </div>
    </StaffShell>
  );
}
