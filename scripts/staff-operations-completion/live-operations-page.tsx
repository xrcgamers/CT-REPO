'use client';

import Link from 'next/link';
import { Activity, AlertCircle, MapPin, UserRound } from 'lucide-react';

import { DataState } from '@/components/data-state';
import { StaffShell } from '@/components/staff-shell';
import { StatusBadge } from '@/components/status-badge';
import { useApiData } from '@/components/use-api-data';
import type { ApiEnvelope } from '@/types/staff';

type LiveSession = {
  id: string;
  publicCode: string;
  status: string;
  scheduledStartAt: string;
  startedAt?: string | null;
  booking?: {
    id: string;
    publicCode: string;
    serviceType?: string;
    client?: {
      firstName?: string;
      lastName?: string;
      phone?: string;
    };
    serviceLocation?: {
      label?: string;
      addressLine1?: string;
      district?: string;
    };
  };
  caretaker?: {
    publicCode?: string;
    user?: {
      firstName?: string;
      lastName?: string;
      phone?: string;
    };
  };
  complaints?: Array<{
    id: string;
    status: string;
    subject?: string;
  }>;
};

function label(value?: string) {
  return value
    ? value.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
    : '—';
}

export default function LiveOperationsPage() {
  const hook = useApiData<ApiEnvelope<LiveSession[]>>('/staff/live-operations');
  const sessions = Array.isArray(hook.data?.data) ? hook.data.data : [];

  return (
    <StaffShell
      title="Live Operations"
      subtitle="Monitor active care sessions and respond to operational exceptions."
    >
      <DataState loading={hook.loading} error={hook.error}>
        <div className="stack">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Live care queue</h2>
                <p className="muted">
                  En-route, arrived, in-progress and completion-stage sessions from the operational backend.
                </p>
              </div>
              <Activity size={20} />
            </div>

            {sessions.length === 0 ? (
              <p className="muted">There are no active care sessions right now.</p>
            ) : (
              <div className="stack">
                {sessions.map((session) => {
                  const client = session.booking?.client;
                  const caretaker = session.caretaker?.user;
                  const location = session.booking?.serviceLocation;
                  const openProblems = session.complaints?.length ?? 0;

                  return (
                    <article key={session.id} className="panel">
                      <div className="panel-heading">
                        <div>
                          <h3>{session.publicCode}</h3>
                          <p className="muted">
                            Booking {session.booking?.publicCode ?? '—'} · {label(session.booking?.serviceType)}
                          </p>
                        </div>
                        <StatusBadge value={session.status} />
                      </div>

                      <div className="detail-grid">
                        <div className="detail-item">
                          <span>Scheduled</span>
                          <strong>{new Date(session.scheduledStartAt).toLocaleString()}</strong>
                        </div>
                        <div className="detail-item">
                          <span>Client</span>
                          <strong>
                            {[client?.firstName, client?.lastName].filter(Boolean).join(' ') || '—'}
                          </strong>
                          {client?.phone ? <small className="muted">{client.phone}</small> : null}
                        </div>
                        <div className="detail-item">
                          <span><UserRound size={14} /> Caretaker</span>
                          <strong>
                            {[caretaker?.firstName, caretaker?.lastName].filter(Boolean).join(' ') ||
                              session.caretaker?.publicCode ||
                              '—'}
                          </strong>
                        </div>
                        <div className="detail-item">
                          <span><MapPin size={14} /> Location</span>
                          <strong>
                            {location?.label || location?.addressLine1 || location?.district || '—'}
                          </strong>
                        </div>
                        <div className="detail-item">
                          <span>Open reported problems</span>
                          <strong>{openProblems}</strong>
                          {openProblems > 0 ? (
                            <small className="muted">
                              <AlertCircle size={13} /> Requires operational attention
                            </small>
                          ) : null}
                        </div>
                      </div>

                      <div className="action-row">
                        <Link href={`/live-operations/${session.id}`} className="primary-button">
                          Open session
                        </Link>
                        {session.booking?.id ? (
                          <Link href={`/bookings/${session.booking.id}`}>
                            Open booking
                          </Link>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </DataState>
    </StaffShell>
  );
}
