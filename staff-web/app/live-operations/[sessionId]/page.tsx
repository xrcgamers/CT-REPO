'use client';

import { useParams } from 'next/navigation';

import {
  SessionActions,
} from '@/components/operations/session-actions';
import { ProblemResolution } from '@/components/operations/problem-resolution';
import {
  DataState,
} from '@/components/data-state';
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

type SessionDetail = {
  id: string;
  publicCode: string;
  status: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  startedAt?: string;
  finishRequestedAt?: string;
  completedAt?: string;
  actualWorkedSeconds?: number;
  complaints?: Array<{
    id: string;
    status: string;
    subject: string;
    description: string;
    resolution?: string | null;
    createdAt: string;
  }>;
};

export default function SessionDetailPage() {
  const params = useParams<{
    sessionId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<SessionDetail>
    >(
      `/staff/live-operations/${params.sessionId}`,
    );

  const session = hook.data?.data;

  return (
    <StaffShell
      title={
        session
          ? `Session ${session.publicCode}`
          : 'Session'
      }
      subtitle="Live session detail and audited staff overrides."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {session && (
          <>
            <section className="panel">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Status</span>
                  <StatusBadge
                    value={session.status}
                  />
                </div>
                <div className="detail-item">
                  <span>Scheduled</span>
                  <strong>
                    {new Date(
                      session.scheduledStartAt,
                    ).toLocaleString()}
                  </strong>
                </div>
                <div className="detail-item">
                  <span>Started</span>
                  <strong>
                    {session.startedAt
                      ? new Date(
                          session.startedAt,
                        ).toLocaleString()
                      : '—'}
                  </strong>
                </div>
              </div>
            </section>

            <section className="panel">
              <h2>Reported problems</h2>
              <p className="muted">
                Resolving the blocking complaint allows the normal completion flow to continue. It does not mark the session completed or paid.
              </p>
              <ProblemResolution
                complaints={session.complaints ?? []}
                onChanged={hook.reload}
              />
            </section>

            <section className="panel">
              <h2>Staff overrides</h2>
              <SessionActions
                sessionId={session.id}
                onChanged={hook.reload}
              />
            </section>
          </>
        )}
      </DataState>
    </StaffShell>
  );
}
