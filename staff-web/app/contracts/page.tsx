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

type Contract = {
  id: string;
  publicCode?: string;
  status: string;
  serviceType: string;
  startDate?: string;
  endDate?: string;
  client?: {
    firstName?: string;
    lastName?: string;
  };
  primaryCaretaker?: {
    publicCode?: string;
    user?: {
      firstName?: string;
      lastName?: string;
    };
  };
};

export default function ContractsPage() {
  const { data, loading, error } =
    useApiData<ApiEnvelope<Contract[]>>(
      '/staff/contracts',
    );

  const rows = data?.data ?? [];

  return (
    <StaffShell
      title="Contracts"
      subtitle="Active contracts and items requiring staff intervention."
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
              header: 'Contract',
              cell: (row) => (
                <strong>
                  {row.publicCode ?? row.id}
                </strong>
              ),
            },
            {
              header: 'Client',
              cell: (row) =>
                [
                  row.client?.firstName,
                  row.client?.lastName,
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
              header: 'Primary CT',
              cell: (row) =>
                [
                  row.primaryCaretaker?.user
                    ?.firstName,
                  row.primaryCaretaker?.user
                    ?.lastName,
                ]
                  .filter(Boolean)
                  .join(' ') ||
                row.primaryCaretaker
                  ?.publicCode ||
                'Not assigned',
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
