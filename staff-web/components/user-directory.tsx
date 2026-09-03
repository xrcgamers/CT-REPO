'use client';

import {
  FormEvent,
  useState,
} from 'react';

import {
  apiFetch,
} from '@/lib/api';
import {
  DataState,
} from '@/components/data-state';
import {
  SimpleTable,
} from '@/components/simple-table';
import {
  StatusBadge,
} from '@/components/status-badge';
import type {
  ApiEnvelope,
} from '@/types/staff';

type UserRow = {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  role: string;
  status: string;
  caretakerProfile?: {
    id: string;
    publicCode?: string;
    operationalStatus?: string;
  };
};

export function UserDirectory({
  role,
}: {
  role: 'CLIENT' | 'CARETAKER';
}) {
  const [q, setQ] = useState('');
  const [rows, setRows] =
    useState<UserRow[]>([]);
  const [loading, setLoading] =
    useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] =
    useState(false);

  async function search(event?: FormEvent) {
    event?.preventDefault();
    setLoading(true);
    setError('');
    setSearched(true);

    try {
      const result =
        await apiFetch<
          ApiEnvelope<UserRow[]>
        >(
          `/staff/users?role=${role}&q=${encodeURIComponent(
            q,
          )}&limit=50`,
        );
      setRows(result.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Search failed',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form
        className="toolbar"
        onSubmit={search}
      >
        <input
          placeholder={
            role === 'CARETAKER'
              ? 'Search name, CT code, phone or email'
              : 'Search name, phone or email'
          }
          value={q}
          onChange={(e) =>
            setQ(e.target.value)
          }
        />
        <button className="primary-button">
          Search
        </button>
      </form>

      <DataState
        loading={loading}
        error={error}
        empty={
          searched &&
          !loading &&
          rows.length === 0
        }
      >
        {searched && rows.length > 0 && (
          <SimpleTable
            rows={rows}
            keyOf={(row) => row.id}
            columns={[
              {
                header: 'Name',
                cell: (row) => (
                  <strong>
                    {[
                      row.firstName,
                      row.lastName,
                    ]
                      .filter(Boolean)
                      .join(' ') || '—'}
                  </strong>
                ),
              },
              ...(role === 'CARETAKER'
                ? [
                    {
                      header: 'CT code',
                      cell: (row: UserRow) =>
                        row.caretakerProfile
                          ?.publicCode ?? '—',
                    },
                  ]
                : []),
              {
                header: 'Phone',
                cell: (row) =>
                  row.phone || '—',
              },
              {
                header: 'Email',
                cell: (row) =>
                  row.email || '—',
              },
              {
                header: 'Account',
                cell: (row) => (
                  <StatusBadge
                    value={row.status}
                  />
                ),
              },
            ]}
          />
        )}
      </DataState>

      {!searched && (
        <div className="panel muted">
          Search to load records.
        </div>
      )}
    </>
  );
}
