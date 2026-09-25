'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { StaffShell } from '@/components/staff-shell';
import { CaretakerIntakeNav } from '@/components/caretaker-intake-nav';
import { caretakerIntakeApi } from '@/lib/caretaker-intake-api';

type Candidate = {
  id: string;
  firstName: string;
  lastName: string;
  interviewReference: string;
  interviewAt: string;
  phone: string;
  email?: string | null;
  status: string;
  duplicateReviewStatus: string;
  serviceEligibilities?: Array<{ serviceType: string }>;
  requestedServices?: Array<{ serviceType: string }>;
  agreements?: Array<{ status: string }>;
};

const SERVICES = [
  'BABY_CARE',
  'ELDERLY_CARE',
  'SPECIAL_NEEDS_CARE',
  'HOME_CARE',
];

function label(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function CandidatesPage() {
  const [items, setItems] = useState<Candidate[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const [form, setForm] = useState({
    interviewReference: '',
    interviewAt: '',
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    serviceTypes: [] as string[],
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await caretakerIntakeApi.listCandidates(status || undefined);
      setItems(Array.isArray(result?.data) ? result.data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load candidates');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;

    return items.filter((item) =>
      [
        item.firstName,
        item.lastName,
        item.interviewReference,
        item.phone,
        item.email ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [items, query]);

  async function addCandidate(event: FormEvent) {
  event.preventDefault();
  setBusy(true);
  setError('');

  try {
    const rawPhone = form.phone.trim();

    let normalizedPhone = rawPhone.replace(/\s+/g, '');

    if (/^07\d{8}$/.test(normalizedPhone)) {
      normalizedPhone = `+256${normalizedPhone.slice(1)}`;
    } else if (/^2567\d{8}$/.test(normalizedPhone)) {
      normalizedPhone = `+${normalizedPhone}`;
    } else if (!/^\+2567\d{8}$/.test(normalizedPhone)) {
      throw new Error(
        'Enter a valid Ugandan phone number such as 0771234567 or +256771234567.',
      );
    }

    if (!form.serviceTypes.length) {
      throw new Error('Select at least one service to assess.');
    }

    await caretakerIntakeApi.createCandidate({
      interviewReference: form.interviewReference.trim(),
      interviewAt: form.interviewAt,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      phone: normalizedPhone,
      email: form.email.trim() || undefined,
      serviceTypes: form.serviceTypes,
    });

    setForm({
      interviewReference: '',
      interviewAt: '',
      firstName: '',
      lastName: '',
      phone: '',
      email: '',
      serviceTypes: [],
    });

    setShowAdd(false);
    await load();
  } catch (e) {
    setError(
      e instanceof Error ? e.message : 'Failed to add candidate',
    );
  } finally {
    setBusy(false);
  }
}

  async function bulkAccept() {
    if (!selected.length) return;
    if (!confirm(`Accept and register ${selected.length} ready candidate(s)?`)) return;
    setBusy(true);
    setError('');
    try {
      const result = await caretakerIntakeApi.bulkAcceptV2Candidates(selected);
      const accepted = result?.data?.accepted ?? 0;
      const failed = result?.data?.failed ?? 0;
      alert(`Bulk acceptance complete. Accepted: ${accepted}. Failed: ${failed}.`);
      setSelected([]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bulk acceptance failed');
    } finally {
      setBusy(false);
    }
  }

  function toggleSelected(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  }

  function toggleService(serviceType: string) {
    setForm((current) => ({
      ...current,
      serviceTypes: current.serviceTypes.includes(serviceType)
        ? current.serviceTypes.filter((x) => x !== serviceType)
        : [...current.serviceTypes, serviceType],
    }));
  }

  return (
    <StaffShell
      title="Caretakers"
      subtitle="Candidate intake, review, eligibility and caretaker activation."
    >
      <CaretakerIntakeNav />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, interview ref, phone or email"
          style={{ minWidth: 320, padding: 10 }}
        />

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ padding: 10 }}
        >
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="IN_REVIEW">In review</option>
          <option value="READY_FOR_DECISION">Ready for decision</option>
          <option value="REJECTED">Rejected</option>
          <option value="REGISTERED">Registered</option>
          <option value="ENTERED">Entered (legacy)</option>
          <option value="NEEDS_REVIEW">Needs review (legacy)</option>
          <option value="READY_TO_REGISTER">Ready to register (legacy)</option>
        </select>

        <button onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Close' : '+ Add Candidate'}
        </button>

        <Link href="/caretakers/imports">Import Excel</Link>

        <button disabled={busy || selected.length === 0} onClick={bulkAccept}>
          {busy ? 'Working...' : `Accept selected (${selected.length})`}
        </button>
      </div>

      {error ? <p style={{ color: 'crimson' }}>{error}</p> : null}

      {showAdd ? (
        <form
          onSubmit={addCandidate}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
            padding: 16,
            border: '1px solid #e5e7eb',
            borderRadius: 10,
            marginBottom: 20,
          }}
        >
          <input
            required
            placeholder="Interview Reference"
            value={form.interviewReference}
            onChange={(e) =>
              setForm({ ...form, interviewReference: e.target.value })
            }
          />
          <input
            required
            type="date"
            value={form.interviewAt}
            onChange={(e) => setForm({ ...form, interviewAt: e.target.value })}
          />
          <input
            required
            placeholder="First Name"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          />
          <input
            required
            placeholder="Last Name"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          />
          <input
            required
            type="tel"
            placeholder="0771234567 or +256771234567"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />

          <fieldset style={{ gridColumn: '1 / -1' }}>
            <legend>Services to assess</legend>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              {SERVICES.map((service) => (
                <label key={service}>
                  <input
                    type="checkbox"
                    checked={form.serviceTypes.includes(service)}
                    onChange={() => toggleService(service)}
                  />{' '}
                  {label(service)}
                </label>
              ))}
            </div>
          </fieldset>

          <button disabled={busy} type="submit">
            {busy ? 'Saving�?�' : 'Save Candidate'}
          </button>
        </form>
      ) : null}

      {loading ? (
        <p>Loading candidates�?�</p>
      ) : filtered.length === 0 ? (
        <p>No candidates found.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                {['Select', 'Name', 'Interview Ref', 'Phone', 'Services', 'Agreement', 'Status', ''].map(
                  (heading) => (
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
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td style={{ padding: 10 }}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.firstName} ${item.lastName}`}
                      checked={selected.includes(item.id)}
                      disabled={busy || item.status === 'REGISTERED'}
                      onChange={() => toggleSelected(item.id)}
                    />
                  </td>
                  <td style={{ padding: 10 }}>
                    {item.firstName} {item.lastName}
                  </td>
                  <td style={{ padding: 10 }}>{item.interviewReference}</td>
                  <td style={{ padding: 10 }}>{item.phone}</td>
                  <td style={{ padding: 10 }}>
                    {(item.requestedServices?.length
                      ? item.requestedServices
                      : item.serviceEligibilities ?? [])
                      .map((x) => label(x.serviceType))
                      .join(', ') || 'Not set'}
                  </td>
                  <td style={{ padding: 10 }}>
                    {(item.agreements ?? []).some((x) =>
                      ['VERIFIED', 'ACTIVE'].includes(x.status),
                    )
                      ? 'Verified'
                      : 'Required'}
                  </td>
                  <td style={{ padding: 10 }}>{label(item.status)}</td>
                  <td style={{ padding: 10 }}>
                    <Link href={`/caretakers/candidates/${item.id}`}>Open</Link>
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
