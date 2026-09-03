'use client';

import Link from 'next/link';
import { ChangeEvent, useEffect, useState } from 'react';
import { StaffShell } from '@/components/staff-shell';
import { CaretakerIntakeNav } from '@/components/caretaker-intake-nav';
import { caretakerIntakeApi } from '@/lib/caretaker-intake-api';

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function ImportsPage() {
  const [imports, setImports] = useState<any[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const result = await caretakerIntakeApi.listImports();
      setImports(Array.isArray(result?.data) ? result.data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load imports');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
  }

  async function upload() {
    if (!file) return;

    setBusy(true);
    setError('');
    try {
      await caretakerIntakeApi.uploadExcel(file);
      setFile(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <StaffShell
      title="Caretaker Imports"
      subtitle="Upload Caretake's passed-candidate Excel template and review exceptions before creating candidate records."
    >
      <CaretakerIntakeNav />

      {error ? <p style={{ color: 'crimson' }}>{error}</p> : null}

      <section
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 22,
          padding: 16,
          border: '1px solid #e5e7eb',
          borderRadius: 10,
        }}
      >
        <button type="button" onClick={() => void caretakerIntakeApi.downloadTemplate()}>
          Download Caretake Template
        </button>

        <input type="file" accept=".xlsx" onChange={chooseFile} />

        <button type="button" onClick={upload} disabled={!file || busy}>
          {busy ? 'Uploading…' : 'Validate Excel'}
        </button>
      </section>

      {imports.length === 0 ? (
        <p>No recruitment imports yet.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {[
                  'Import',
                  'File',
                  'Rows',
                  'Valid',
                  'Duplicates',
                  'Invalid',
                  'Status',
                  '',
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
              {imports.map((item) => (
                <tr key={item.id}>
                  <td style={{ padding: 10 }}>{item.publicCode}</td>
                  <td style={{ padding: 10 }}>{item.originalFileName}</td>
                  <td style={{ padding: 10 }}>{item.totalRows}</td>
                  <td style={{ padding: 10 }}>{item.validRows}</td>
                  <td style={{ padding: 10 }}>{item.duplicateRows}</td>
                  <td style={{ padding: 10 }}>{item.invalidRows}</td>
                  <td style={{ padding: 10 }}>{label(item.status)}</td>
                  <td style={{ padding: 10 }}>
                    <Link href={`/caretakers/imports/${item.id}`}>Review</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </StaffShell>
  );
}
