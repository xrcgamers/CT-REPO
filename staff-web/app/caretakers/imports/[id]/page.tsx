'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { StaffShell } from '@/components/staff-shell';
import { CaretakerIntakeNav } from '@/components/caretaker-intake-nav';
import { caretakerIntakeApi } from '@/lib/caretaker-intake-api';

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ImportDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [batch, setBatch] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const result = await caretakerIntakeApi.getImport(id);
      setBatch(result.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load import');
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  async function confirmImport() {
    if (
      !confirm(
        'Create candidate records from all rows currently marked VALID? Invalid and duplicate rows will remain for review.',
      )
    ) {
      return;
    }

    setBusy(true);
    setError('');
    try {
      const result = await caretakerIntakeApi.confirmImport(id);
      alert(
        `Imported ${result.data.importedRows ?? 0} row(s). Status: ${label(
          result.data.status,
        )}`,
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  }

  const validCount =
    batch?.rows?.filter((row: any) => row.status === 'VALID').length ?? 0;

  return (
    <StaffShell
      title="Import Review"
      subtitle="Nothing is silently skipped. Review exceptions, then confirm valid rows."
    >
      <CaretakerIntakeNav />

      {error ? <p style={{ color: 'crimson' }}>{error}</p> : null}

      {!batch ? (
        <p>Loading import…</p>
      ) : (
        <>
          <section style={{ marginBottom: 18 }}>
            <h3>{batch.publicCode}</h3>
            <p>{batch.originalFileName}</p>
            <p>
              {batch.validRows} valid · {batch.duplicateRows} duplicate ·{' '}
              {batch.invalidRows} invalid
            </p>
            <p>Status: {label(batch.status)}</p>

            <button
              type="button"
              disabled={busy || validCount === 0}
              onClick={confirmImport}
            >
              {busy ? 'Importing…' : `Confirm ${validCount} Valid Row(s)`}
            </button>
          </section>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {[
                    'Row',
                    'Interview Ref',
                    'Name',
                    'Phone',
                    'Email',
                    'Status',
                    'Issues',
                  ].map((heading) => (
                    <th
                      key={heading}
                      style={{
                        textAlign: 'left',
                        padding: 10,
                        borderBottom: '1px solid #e5e7eb',
                      }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(batch.rows ?? []).map((row: any) => (
                  <tr key={row.id}>
                    <td style={{ padding: 10 }}>{row.rowNumber}</td>
                    <td style={{ padding: 10 }}>
                      {row.interviewReference || '—'}
                    </td>
                    <td style={{ padding: 10 }}>
                      {[row.firstName, row.lastName].filter(Boolean).join(' ') || '—'}
                    </td>
                    <td style={{ padding: 10 }}>{row.phone || '—'}</td>
                    <td style={{ padding: 10 }}>{row.email || '—'}</td>
                    <td style={{ padding: 10 }}>{label(row.status)}</td>
                    <td style={{ padding: 10 }}>
                      {Array.isArray(row.validationErrors)
                        ? row.validationErrors.join('; ')
                        : row.duplicateMatches
                          ? 'Duplicate match requires review'
                          : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </StaffShell>
  );
}
