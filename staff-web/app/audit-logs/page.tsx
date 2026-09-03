'use client';

import {
  DataState,
} from '@/components/data-state';
import {
  SimpleTable,
} from '@/components/simple-table';
import {
  StaffShell,
} from '@/components/staff-shell';
import {
  useApiData,
} from '@/components/use-api-data';
import type {
  ApiEnvelope,
} from '@/types/staff';

type Audit = {
  id: string;
  actorId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  reason?: string;
  createdAt: string;
};

export default function AuditLogsPage() {
  const { data, loading, error } =
    useApiData<ApiEnvelope<Audit[]>>(
      '/staff/audit-logs?limit=100',
    );

  const rows = data?.data ?? [];

  return (
    <StaffShell
      title="Audit logs"
      subtitle="Immutable operational trail for high-risk staff actions."
    >
      <DataState
        loading={loading}
        error={error}
        empty={!loading && rows.length === 0}
      >
        <SimpleTable
          rows={rows}
          keyOf={(row) => row.id}
          columns={[
            {
              header: 'Time',
              cell: (row) =>
                new Date(
                  row.createdAt,
                ).toLocaleString(),
            },
            {
              header: 'Action',
              cell: (row) => (
                <strong>{row.action}</strong>
              ),
            },
            {
              header: 'Entity',
              cell: (row) =>
                `${row.entityType}${
                  row.entityId
                    ? ` · ${row.entityId}`
                    : ''
                }`,
            },
            {
              header: 'Reason',
              cell: (row) =>
                row.reason || '—',
            },
            {
              header: 'Actor',
              cell: (row) =>
                row.actorId || 'System',
            },
          ]}
        />
      </DataState>
    </StaffShell>
  );
}
