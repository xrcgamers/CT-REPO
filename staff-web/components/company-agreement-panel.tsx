'use client';

import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  companyAgreementApi,
  uploadAgreementPdf,
} from '@/lib/company-agreement-api';

type Agreement = {
  id: string;
  agreementVersion: string;
  status: string;
  signedAt: string;
  fileName: string;
  verifiedAt?: string | null;
  notes?: string | null;
};

function label(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function CompanyAgreementPanel({
  candidateId,
  onChanged,
}: {
  candidateId: string;
  onChanged?: () => void | Promise<void>;
}) {
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [agreementVersion, setAgreementVersion] = useState('1.0');
  const [signedAt, setSignedAt] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');

    try {
      const result = await companyAgreementApi.list(candidateId);
      setAgreements(
        Array.isArray(result?.data) ? result.data : [],
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Failed to load agreements',
      );
    }
  }, [candidateId]);

  useEffect(() => {
    void load();
  }, [load]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (!file) {
      setError('Choose the signed PDF first');
      return;
    }

    setBusy(true);
    setError('');

    try {
      await uploadAgreementPdf(
        candidateId,
        file,
        agreementVersion,
        signedAt,
        notes || undefined,
      );

      setFile(null);
      setSignedAt('');
      setNotes('');

      await load();
      await onChanged?.();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Agreement upload failed',
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(agreementId: string) {
    if (
      !confirm(
        'Verify this signed Caretake company agreement?',
      )
    ) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      await companyAgreementApi.verify(
        candidateId,
        agreementId,
      );

      await load();
      await onChanged?.();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Agreement verification failed',
      );
    } finally {
      setBusy(false);
    }
  }

  async function download(agreementId: string) {
    setBusy(true);
    setError('');

    try {
      const result = await companyAgreementApi.download(
        candidateId,
        agreementId,
      );

      window.open(
        result.data.downloadUrl,
        '_blank',
        'noopener,noreferrer',
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Agreement download failed',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      style={{
        border: '1px solid #e5e7eb',
        borderRadius: 10,
        padding: 16,
      }}
    >
      <h3 style={{ marginTop: 0 }}>Signed Company Agreement</h3>

      {error ? (
        <p style={{ color: 'crimson' }}>{error}</p>
      ) : null}

      {agreements.length > 0 ? (
        <div style={{ marginBottom: 20 }}>
          {agreements.map((agreement) => (
            <div
              key={agreement.id}
              style={{
                borderBottom: '1px solid #e5e7eb',
                padding: '10px 0',
              }}
            >
              <div>
                <strong>{agreement.fileName}</strong>
              </div>
              <div>
                Version {agreement.agreementVersion} ·{' '}
                {new Date(
                  agreement.signedAt,
                ).toLocaleDateString()}{' '}
                · {label(agreement.status)}
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  marginTop: 8,
                }}
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void download(agreement.id)
                  }
                >
                  View PDF
                </button>

                {agreement.status === 'MATCHED' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void verify(agreement.id)
                    }
                  >
                    Verify Agreement
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p>No company agreement uploaded yet.</p>
      )}

      {agreements.some((agreement) =>
        ['MATCHED', 'VERIFIED', 'ACTIVE'].includes(
          agreement.status,
        ),
      ) ? null : (
        <form
          onSubmit={submit}
          style={{
            display: 'grid',
            gap: 10,
            maxWidth: 520,
          }}
        >
          <label>
            Agreement version
            <input
              required
              value={agreementVersion}
              onChange={(e) =>
                setAgreementVersion(e.target.value)
              }
            />
          </label>

          <label>
            Date signed
            <input
              required
              type="date"
              value={signedAt}
              onChange={(e) =>
                setSignedAt(e.target.value)
              }
            />
          </label>

          <label>
            Signed agreement PDF
            <input
              required
              type="file"
              accept="application/pdf,.pdf"
              onChange={chooseFile}
            />
          </label>

          <label>
            Notes
            <textarea
              value={notes}
              onChange={(e) =>
                setNotes(e.target.value)
              }
            />
          </label>

          <button
            type="submit"
            disabled={busy || !file}
          >
            {busy
              ? 'Uploading…'
              : 'Upload Signed Agreement'}
          </button>
        </form>
      )}
    </section>
  );
}
