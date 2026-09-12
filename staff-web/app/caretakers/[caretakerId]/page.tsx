'use client';

import { useParams } from 'next/navigation';

import {
  CaretakerSuspendAction,
} from '@/components/operations/caretaker-actions';
import {
  CaretakerServiceEditor,
} from '@/components/operations/caretaker-service-editor';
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

type CaretakerDetail = {
  id: string;
  publicCode: string;
  operationalStatus: string;
  availabilityStatus: string;
  rating: number;
  totalJobs: number;
  totalHours: number;
  services?: Array<{
    id: string;
    serviceType: string;
    active: boolean;
    notes?: string | null;
  }>;
  documents?: Array<{
    id: string;
    type: string;
    verificationStatus?: string;
    status?: string;
    expiresAt?: string;
  }>;
  user?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    status?: string;
  };
};

export default function CaretakerDetailPage() {
  const params = useParams<{
    caretakerId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<CaretakerDetail>
    >(
      `/staff/caretakers/${params.caretakerId}`,
    );

  const ct =
    hook.data?.data;

  return (
    <StaffShell
      title={
        ct
          ? `${ct.publicCode} · ${[
              ct.user?.firstName,
              ct.user?.lastName,
            ]
              .filter(Boolean)
              .join(' ')}`
          : 'Caretaker'
      }
      subtitle="Manage the registered Caretaker profile, approved services, verification and operational controls."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {ct && (
          <>
            <section className="panel">
              <div className="panel-heading">
                <h2>
                  Caretaker overview
                </h2>
              </div>

              <div className="detail-grid">
                <div className="detail-item">
                  <span>
                    Operational
                  </span>
                  <StatusBadge
                    value={
                      ct.operationalStatus
                    }
                  />
                </div>

                <div className="detail-item">
                  <span>
                    Availability
                  </span>
                  <StatusBadge
                    value={
                      ct.availabilityStatus
                    }
                  />
                </div>

                <div className="detail-item">
                  <span>
                    Account
                  </span>
                  {ct.user?.status ? (
                    <StatusBadge
                      value={
                        ct.user.status
                      }
                    />
                  ) : (
                    <strong>
                      —
                    </strong>
                  )}
                </div>

                <div className="detail-item">
                  <span>
                    Rating
                  </span>
                  <strong>
                    {ct.rating}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>
                    Jobs
                  </span>
                  <strong>
                    {ct.totalJobs}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>
                    Hours
                  </span>
                  <strong>
                    {ct.totalHours}
                  </strong>
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <h2>
                  Personal details
                </h2>
              </div>

              <div className="detail-grid">
                <div className="detail-item">
                  <span>
                    Name
                  </span>
                  <strong>
                    {[
                      ct.user?.firstName,
                      ct.user?.lastName,
                    ]
                      .filter(Boolean)
                      .join(' ') ||
                      '—'}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>
                    Phone
                  </span>
                  <strong>
                    {ct.user?.phone ||
                      '—'}
                  </strong>
                </div>

                <div className="detail-item">
                  <span>
                    Email
                  </span>
                  <strong>
                    {ct.user?.email ||
                      '—'}
                  </strong>
                </div>
              </div>
            </section>

            <CaretakerServiceEditor
              caretakerId={ct.id}
              services={
                ct.services ??
                []
              }
              onChanged={
                hook.reload
              }
            />

            <section className="panel">
              <div className="panel-heading">
                <h2>
                  Documents
                </h2>
                <span className="count-pill">
                  {ct.documents
                    ?.length ??
                    0}
                </span>
              </div>

              {(ct.documents ?? [])
                .length === 0 ? (
                <p className="muted">
                  No documents recorded
                  for this Caretaker.
                </p>
              ) : (
                <div className="queue-list">
                  {(ct.documents ??
                    []).map(
                    (doc) => (
                      <div
                        className="queue-row"
                        key={doc.id}
                      >
                        <strong>
                          {doc.type}
                        </strong>

                        <StatusBadge
                          value={
                            doc.verificationStatus ??
                            doc.status ??
                            'UNKNOWN'
                          }
                        />

                        <span>
                          {doc.expiresAt
                            ? new Date(
                                doc.expiresAt,
                              ).toLocaleDateString()
                            : 'No expiry'}
                        </span>
                      </div>
                    ),
                  )}
                </div>
              )}
            </section>

            <section className="panel">
              <h2>
                Operational controls
              </h2>

              <p className="muted">
                Suspending a Caretaker
                removes them from new
                assignments and disables
                active service approvals.
              </p>

              <CaretakerSuspendAction
                caretakerId={
                  ct.id
                }
                onChanged={
                  hook.reload
                }
              />
            </section>
          </>
        )}
      </DataState>
    </StaffShell>
  );
}
