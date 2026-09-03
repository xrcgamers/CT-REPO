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

type Booking = {
  id: string;
  publicCode: string;
  serviceType: string;
  bookingMode: string;
  status: string;
  requestedStartAt: string;
  requestedDurationMinutes: number;
  client: {
    firstName?: string;
    lastName?: string;
    phone?: string;
  };
  assignments?: Array<{
    caretaker?: {
      publicCode?: string;
      user?: {
        firstName?: string;
        lastName?: string;
      };
    };
  }>;
};

export default function BookingsPage() {
  const { data, loading, error } =
    useApiData<ApiEnvelope<Booking[]>>(
      '/staff/bookings?limit=50',
    );

  const rows = data?.data ?? [];

  return (
    <StaffShell
      title="Bookings"
      subtitle="Submitted, matching, confirmed and historical booking operations."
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
              header: 'Booking',
              cell: (row) => (
                <strong>{row.publicCode}</strong>
              ),
            },
            {
              header: 'Client',
              cell: (row) =>
                [
                  row.client.firstName,
                  row.client.lastName,
                ]
                  .filter(Boolean)
                  .join(' ') || '—',
            },
            {
              header: 'Service',
              cell: (row) =>
                row.serviceType.replaceAll(
                  '_',
                  ' ',
                ),
            },
            {
              header: 'Mode',
              cell: (row) => row.bookingMode,
            },
            {
              header: 'Start',
              cell: (row) =>
                new Date(
                  row.requestedStartAt,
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
