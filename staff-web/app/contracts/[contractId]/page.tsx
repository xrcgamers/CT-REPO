'use client';

import { useParams } from 'next/navigation';

import {
  ContractActions,
} from '@/components/operations/contract-actions';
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

type ContractDetail = {
  id: string;
  publicCode?: string;
  status: string;
  serviceType: string;
  startDate?: string;
  endDate?: string;
  sessions?: Array<{
    id: string;
    status: string;
    scheduledStartAt: string;
    scheduledEndAt?: string | null;
  }>;
  amendments?: Array<{
    id: string;
    type: string;
    status: string;
    reason?: string | null;

    clientAcknowledgedAt?: string | null;
    caretakerAcknowledgedAt?: string | null;

    createdAt?: string;
    rejectionReason?: string | null;
  }>;
  compensations?: unknown[];
};

export default function ContractDetailPage() {
  const params = useParams<{
    contractId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<ContractDetail>
    >(
      `/staff/contracts/${params.contractId}`,
    );

  const contract = hook.data?.data;

  return (
    <StaffShell
      title={
        contract
          ? `Contract ${
              contract.publicCode ??
              contract.id
            }`
          : 'Contract'
      }
      subtitle="Contract operations, amendments, compensation and relief."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {contract && (
          <>
            <section className="panel">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Status</span>
                  <StatusBadge
                    value={contract.status}
                  />
                </div>
                <div className="detail-item">
                  <span>Service</span>
                  <strong>
                    {contract.serviceType}
                  </strong>
                </div>
                <div className="detail-item">
                  <span>Sessions</span>
                  <strong>
                    {contract.sessions?.length ??
                      0}
                  </strong>
                </div>
              </div>
            </section>

            {contract.sessions?.length ? (
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Upcoming care dates</h2>
                    <p className="muted">
                      Contract occurrences are also visible in Care Calendar.
                    </p>
                  </div>
                </div>

                <div className="grid gap-2">
                  {[...contract.sessions]
                    .sort(
                      (left, right) =>
                        new Date(
                          left.scheduledStartAt,
                        ).getTime() -
                        new Date(
                          right.scheduledStartAt,
                        ).getTime(),
                    )
                    .slice(0, 12)
                    .map(
                      session => (
                        <div
                          key={session.id}
                          className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <strong className="text-sm text-slate-800">
                              {new Date(
                                session.scheduledStartAt,
                              ).toLocaleString(
                                'en-UG',
                                {
                                  timeZone:
                                    'Africa/Kampala',
                                },
                              )}
                            </strong>

                            {session.scheduledEndAt ? (
                              <div className="mt-1 text-xs text-slate-500">
                                Ends{' '}
                                {new Date(
                                  session.scheduledEndAt,
                                ).toLocaleTimeString(
                                  'en-UG',
                                  {
                                    timeZone:
                                      'Africa/Kampala',
                                    hour:
                                      'numeric',
                                    minute:
                                      '2-digit',
                                  },
                                )}
                              </div>
                            ) : null}
                          </div>

                          <StatusBadge
                            value={session.status}
                          />
                        </div>
                      ),
                    )}
                </div>
              </section>
            ) : null}

            {contract.amendments?.length ? (
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Contract changes</h2>
                    <p className="muted">
                      Pending changes require both
                      parties to acknowledge them
                      before staff approval.
                    </p>
                  </div>
                </div>

                <div className="grid gap-2">
                  {contract.amendments.map(
                    amendment => (
                      <div
                        key={
                          amendment.id
                        }
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong>
                            {amendment.type.replaceAll(
                              '_',
                              ' ',
                            )}
                          </strong>

                          <StatusBadge
                            value={
                              amendment.status
                            }
                          />
                        </div>

                        {amendment.reason ? (
                          <p className="mt-2 text-sm text-slate-600">
                            {
                              amendment.reason
                            }
                          </p>
                        ) : null}

                        <p className="mt-2 text-xs text-slate-500">
                          Client:{' '}
                          {amendment.clientAcknowledgedAt
                            ? 'Acknowledged'
                            : 'Waiting'}
                          {' · '}
                          Caretaker:{' '}
                          {amendment.caretakerAcknowledgedAt
                            ? 'Acknowledged'
                            : 'Waiting'}
                        </p>

                        {amendment.rejectionReason ? (
                          <p className="mt-2 text-xs text-red-700">
                            {
                              amendment.rejectionReason
                            }
                          </p>
                        ) : null}
                      </div>
                    ),
                  )}
                </div>
              </section>
            ) : null}

            <section className="panel">
              <h2>Staff actions</h2>
              <ContractActions
                contractId={contract.id}
                status={contract.status}
                onChanged={hook.reload}
              />
            </section>
          </>
        )}
      </DataState>
    </StaffShell>
  );
}
