'use client';

import { useState } from 'react';
import { patchJson } from '@/lib/api';

type Complaint = {
  id: string;
  status: string;
  subject: string;
  description: string;
  resolution?: string | null;
  createdAt: string;
};

export function ProblemResolution({
  complaints,
  onChanged,
}: {
  complaints: Complaint[];
  onChanged: () => void;
}) {
  const [resolution, setResolution] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function resolve(item: Complaint) {
    const text = (resolution[item.id] ?? item.resolution ?? '').trim();
    const auditReason = (reason[item.id] ?? '').trim();
    if (!text) {
      setError('Enter the resolution before marking this problem as resolved.');
      return;
    }
    if (!auditReason) {
      setError('Enter the staff reason for this status change.');
      return;
    }
    setBusy(item.id); setError('');
    try {
      await patchJson(`/staff/complaints/${item.id}`, {
        status: 'RESOLVED',
        resolution: text,
        reason: auditReason,
      });
      onChanged();
    } catch (e: any) {
      setError(e?.message || 'The reported problem could not be resolved. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  if (!complaints.length) {
    return <p className="muted">No reported problems are linked to this session.</p>;
  }

  return (
    <div className="stack">
      {error ? <div className="alert alert-error">{error}</div> : null}
      {complaints.map(item => {
        const closed = ['RESOLVED', 'CLOSED'].includes(item.status);
        return (
          <div className="panel-subsection" key={item.id}>
            <div className="detail-grid">
              <div className="detail-item"><span>Problem</span><strong>{item.subject}</strong></div>
              <div className="detail-item"><span>Status</span><strong>{item.status.replaceAll('_', ' ')}</strong></div>
              <div className="detail-item"><span>Reported</span><strong>{new Date(item.createdAt).toLocaleString()}</strong></div>
            </div>
            <p>{item.description}</p>
            {closed ? (
              <p><strong>Resolution:</strong> {item.resolution || '—'}</p>
            ) : (
              <>
                <label className="field">
                  <span>Resolution</span>
                  <textarea value={resolution[item.id] ?? ''} onChange={e => setResolution(v => ({...v,[item.id]:e.target.value}))} />
                </label>
                <label className="field">
                  <span>Audit reason</span>
                  <input value={reason[item.id] ?? ''} onChange={e => setReason(v => ({...v,[item.id]:e.target.value}))} />
                </label>
                <button className="button button-primary" disabled={busy === item.id} onClick={() => void resolve(item)}>
                  {busy === item.id ? 'Saving…' : 'Mark Resolved'}
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
