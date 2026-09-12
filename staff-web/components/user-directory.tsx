'use client';

import Link from 'next/link';
import {
  FormEvent,
  useCallback,
  useEffect,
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
    useState(true);
  const [error, setError] = useState('');

  const load = useCallback(
    async (
      query: string,
    ) => {
      setLoading(true);
      setError('');

      try {
        const result =
          await apiFetch<
            ApiEnvelope<UserRow[]>
          >(
            `/staff/users?role=${role}&q=${encodeURIComponent(
              query.trim(),
            )}&limit=50`,
          );

        setRows(
          result.data ?? [],
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load records',
        );
      } finally {
        setLoading(false);
      }
    },
    [role],
  );

  /*
   * Operational directories must show records immediately.
   * Search is a filter, not a prerequisite for seeing the
   * registered Caretakers/Clients.
   */
  useEffect(() => {
    void load('');
  }, [load]);

  async function search(
    event?: FormEvent,
  ) {
    event?.preventDefault();
    await load(q);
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

        <button
          className="primary-button"
          type="submit"
          disabled={loading}
        >
          {loading
            ? 'Loading...'
            : 'Search'}
        </button>

        {q && (
          <button
            type="button"
            className="button"
            disabled={loading}
            onClick={() => {
              setQ('');
              void load('');
            }}
          >
            Clear
          </button>
        )}
      </form>

      <DataState
        loading={loading}
        error={error}
        empty={
          !loading &&
          !error &&
          rows.length === 0
        }
      >
        {rows.length > 0 && (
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

              ...(role ===
              'CARETAKER'
                ? [
                    {
                      header:
                        'CT code',
                      cell: (
                        row: UserRow,
                      ) =>
                        row
                          .caretakerProfile
                          ?.publicCode ??
                        '—',
                    },
                    {
                      header:
                        'Operational',
                      cell: (
                        row: UserRow,
                      ) =>
                        row
                          .caretakerProfile
                          ?.operationalStatus ? (
                          <StatusBadge
                            value={
                              row
                                .caretakerProfile
                                .operationalStatus
                            }
                          />
                        ) : (
                          '—'
                        ),
                    },
                  ]
                : []),

              {
                header: 'Phone',
                cell: (row) =>
                  row.phone ||
                  '—',
              },

              {
                header: 'Email',
                cell: (row) =>
                  row.email ||
                  '—',
              },

              {
                header: 'Account',
                cell: (row) => (
                  <StatusBadge
                    value={
                      row.status
                    }
                  />
                ),
              },

              ...(role ===
              'CARETAKER'
                ? [
                    {
                      header:
                        'Manage',
                      cell: (
                        row: UserRow,
                      ) =>
                        row
                          .caretakerProfile
                          ?.id ? (
                          <Link
                            className="button"
                            href={`/caretakers/${row.caretakerProfile.id}`}
                            style={{
                              textDecoration:
                                'none',
                              display:
                                'inline-flex',
                            }}
                          >
                            Open
                          </Link>
                        ) : (
                          <span className="muted">
                            Profile unavailable
                          </span>
                        ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </DataState>
    </>
  );
}
