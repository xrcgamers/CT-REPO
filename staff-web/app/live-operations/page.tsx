'use client';

import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ClipboardList,
} from 'lucide-react';

import { StaffShell } from '@/components/staff-shell';

export default function LiveOperationsPage() {
  return (
    <StaffShell
      title="Live Operations"
      subtitle="Monitor active care sessions and respond to operational exceptions."
    >
      <div className="stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Live care operations</h2>
              <p className="muted">
                Individual session operations are available from
                the session detail screen.
              </p>
            </div>

            <Activity size={20} />
          </div>

          <div className="detail-grid">
            <div className="detail-item">
              <span>Session monitoring</span>
              <strong>Operational detail</strong>
              <small className="muted">
                Open a booking to inspect its associated care
                session and operational state.
              </small>
            </div>

            <div className="detail-item">
              <span>Reported problems</span>
              <strong>Exception handling</strong>
              <small className="muted">
                Session problems are handled from the individual
                session operations screen.
              </small>
            </div>

            <div className="detail-item">
              <span>Staff controls</span>
              <strong>Audited overrides</strong>
              <small className="muted">
                Operational overrides remain attached to the
                affected session.
              </small>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Open operational work</h2>
              <p className="muted">
                Use Bookings to locate care work until the backend
                Live Operations queue endpoint is connected.
              </p>
            </div>

            <ClipboardList size={20} />
          </div>

          <div className="action-row">
            <Link
              href="/bookings"
              className="primary-button"
            >
              <ClipboardList size={17} />
              View Bookings
            </Link>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Live Operations queue</h2>
            </div>

            <AlertCircle size={19} />
          </div>

          <p className="muted">
            The staff frontend does not currently have a confirmed
            backend collection endpoint for the Live Operations
            queue. No placeholder API request is made from this
            page.
          </p>
        </section>
      </div>
    </StaffShell>
  );
}