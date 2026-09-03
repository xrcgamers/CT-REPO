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
  StatusBadge,
} from '@/components/status-badge';
import {
  useApiData,
} from '@/components/use-api-data';
import type {
  ApiEnvelope,
} from '@/types/staff';

type Session = {
  id: string;
  publicCode: string;
  status: string;
  scheduledStartAt: string;
  startedAt?: string;
  booking: {
    publicCode: string;
    serviceType?: string;
    client?: {
      firstName?: string;
      lastName?: string;
      phone?: string;
    };
  };
  caretaker: {
    publicCode?: string;
    user?: {
      firstName?: string;
      lastName?: string;
      phone?: string;
    };
  };
};

export default function LiveOperationsPage() {
  const { data, loading, error } =
    useApiData<ApiEnvelope<Session[]>>(
      '/staff/live-operations',
    );

  const rows = data?.data ?? [];

  return (
    <StaffShell
      title="Live operations"
      subtitle="Sessions currently en route, arrived, in progress or awaiting completion."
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
              header: 'Session',
              cell: (row) => (
                <strong>{row.publicCode}</strong>
              ),
            },
            {
              header: 'Booking',
              cell: (row) =>
                row.booking.publicCode,
            },
            {
              header: 'Client',
              cell: (row) =>
                [
                  row.booking.client?.firstName,
                  row.booking.client?.lastName,
                ]
                  .filter(Boolean)
                  .join(' ') || '—',
            },
            {
              header: 'Caretaker',
              cell: (row) =>
                [
                  row.caretaker.user?.firstName,
                  row.caretaker.user?.lastName,
                ]
                  .filter(Boolean)
                  .join(' ') ||
                row.caretaker.publicCode ||
                '—',
            },
            {
              header: 'Scheduled',
              cell: (row) =>
                new Date(
                  row.scheduledStartAt,
                ).toLocaleString(),
            },
            {
              header: 'Status',
              cell: (row) => (
                <StatusBadge
                  value={row.status}
                />
              ),
            },
          ]}
        />
      </DataState>
    </StaffShell>
  );
}
