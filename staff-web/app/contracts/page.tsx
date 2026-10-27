'use client';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import { StaffShell } from '@/components/staff-shell';
import {
  apiFetch,
  postJson,
} from '@/lib/api';

type Contract = {
  id: string;
  publicCode: string;
  recipientName: string;
  serviceType: string;

  frequency:
    | 'THREE_DAYS_WEEK'
    | 'FIVE_DAYS_WEEK';

  startDate: string;
  endDate: string;

  sameCaretakerPreferred: boolean;

  activityNames: string[];

  pricingSnapshot?: {
    currency: string;
    finalAmount: number;
  } | null;

  scheduleDays: Array<{
    dayOfWeek: string;
    startTime: string;
    durationMinutes: number;
  }>;
};

type ReliefItem = {
  id: string;
  scheduledStartAt: string;

  contract?: {
    recipientName?: string;
    publicCode?: string;
  } | null;
};

type AmendmentItem = {
  id: string;
  type?: string;
  status?: string;
  reason?: string | null;

  clientAcknowledgedAt?: string | null;
  caretakerAcknowledgedAt?: string | null;

  contract?: {
    id?: string;
    recipientName?: string;
    publicCode?: string;
  } | null;
};

type ApiEnvelope<T> = {
  success: true;
  data: T;
};

export default function ContractsPage() {
  const [rows, setRows] =
    useState<Contract[]>([]);

  const [relief, setRelief] =
    useState<ReliefItem[]>([]);

  const [amendments, setAmendments] =
    useState<AmendmentItem[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [busy, setBusy] =
    useState('');

  const load = useCallback(
    async () => {
      try {
        setError('');

        const [
          contractResult,
          reliefResult,
          amendmentResult,
        ] = await Promise.all([
          apiFetch<
            ApiEnvelope<Contract[]>
          >(
            '/staff/contracts/pending',
          ),

          apiFetch<
            ApiEnvelope<ReliefItem[]>
          >(
            '/staff/contracts/relief-needed',
          ),

          apiFetch<
            ApiEnvelope<AmendmentItem[]>
          >(
            '/staff/contracts/amendments',
          ),
        ]);

        setRows(contractResult.data);

        setRelief(
          reliefResult.data,
        );

        setAmendments(
          amendmentResult.data,
        );
      } catch {
        setError(
          'We could not load contract operations. Please try again.',
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function review(
    id: string,
    approve: boolean,
  ) {
    const notes = approve
      ? ''
      : window
          .prompt(
            'Enter the reason for rejecting this contract request.',
          )
          ?.trim();

    if (!approve && !notes) {
      return;
    }

    setBusy(id);
    setError('');

    try {
      await postJson(
        `/staff/contracts/${encodeURIComponent(
          id,
        )}/${
          approve
            ? 'approve'
            : 'reject'
        }`,
        {
          notes:
            notes || undefined,
        },
      );

      await load();
    } catch {
      setError(
        `We could not ${
          approve
            ? 'approve'
            : 'reject'
        } this contract request. Please try again.`,
      );
    } finally {
      setBusy('');
    }
  }

  async function reviewAmendment(
    id: string,
    approve: boolean,
  ) {
    const notes = approve
      ? ''
      : window
          .prompt(
            'Enter the reason for rejecting this contract change.',
          )
          ?.trim();

    if (!approve && !notes) {
      return;
    }

    setBusy(id);
    setError('');

    try {
      await postJson(
        `/staff/contract-amendments/${encodeURIComponent(
          id,
        )}/${
          approve
            ? 'approve'
            : 'reject'
        }`,
        approve
          ? {}
          : {
              reason:
                notes || undefined,
            },
      );

      await load();
    } catch {
      setError(
        `We could not ${
          approve
            ? 'approve'
            : 'reject'
        } this contract change. Please try again.`,
      );
    } finally {
      setBusy('');
    }
  }

  return (
    <StaffShell
      title="Contracts"
      subtitle="Review contract requests, future changes and relief requirements."
    >
      <div className="page-stack">
        {error ? (
          <div className="error-banner">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="panel">
            Loading contract operations...
          </div>
        ) : null}

        {!loading &&
        rows.length === 0 &&
        amendments.length === 0 &&
        relief.length === 0 ? (
          <div className="panel">
            There are currently no
            contract operations requiring
            attention.
          </div>
        ) : null}

        {amendments.length > 0 ? (
          <section className="panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">
                  CONTRACT CHANGES
                </p>

                <h2>
                  Changes awaiting review
                </h2>

                <p>
                  Approved changes apply
                  only to future sessions
                  outside the 48-hour
                  operational lock.
                </p>
              </div>
            </div>

            {amendments.map(
              (item) => (
                <div
                  key={item.id}
                  className="panel"
                >
                  <p>
                    <strong>
                      {item.contract
                        ?.recipientName ||
                        item.contract
                          ?.publicCode ||
                        'Contract'}
                    </strong>
                    {' · '}
                    {item.reason ||
                      'Contract change requested'}
                  </p>

                  <p className="muted">
                    Client:{' '}
                    {item.clientAcknowledgedAt
                      ? 'Acknowledged'
                      : 'Waiting'}
                    {' · '}
                    Caretaker:{' '}
                    {item.caretakerAcknowledgedAt
                      ? 'Acknowledged'
                      : 'Waiting'}
                  </p>

                  <div className="button-row">
                    <button
                      disabled={
                        busy ===
                          item.id ||
                        !item.clientAcknowledgedAt ||
                        !item.caretakerAcknowledgedAt
                      }
                      title={
                        !item.clientAcknowledgedAt ||
                        !item.caretakerAcknowledgedAt
                          ? 'Both client and caretaker must acknowledge this change first.'
                          : undefined
                      }
                      onClick={() =>
                        void reviewAmendment(
                          item.id,
                          true,
                        )
                      }
                    >
                      Approve & Apply
                    </button>

                    <button
                      className="secondary-button"
                      disabled={
                        busy ===
                        item.id
                      }
                      onClick={() =>
                        void reviewAmendment(
                          item.id,
                          false,
                        )
                      }
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ),
            )}
          </section>
        ) : null}

        {relief.length > 0 ? (
          <section className="panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">
                  RELIEF
                </p>

                <h2>
                  Relief caretaker needed
                </h2>

                <p>
                  These contract
                  occurrences require
                  caretaker relief.
                </p>
              </div>
            </div>

            {relief.map(
              (item) => (
                <div
                  key={item.id}
                  className="panel"
                >
                  <p>
                    <strong>
                      {item.contract
                        ?.recipientName ||
                        item.contract
                          ?.publicCode ||
                        'Contract'}
                    </strong>

                    {' · '}

                    {new Date(
                      item.scheduledStartAt,
                    ).toLocaleString(
                      'en-UG',
                      {
                        timeZone:
                          'Africa/Kampala',
                      },
                    )}

                    {' · '}

                    Relief caretaker
                    required.
                  </p>
                </div>
              ),
            )}
          </section>
        ) : null}

        {!loading ? (
          <section className="page-stack">
            <div className="section-heading">
              <div>
                <p className="eyebrow">
                  CONTRACT REQUESTS
                </p>

                <h2>
                  Pending approval
                </h2>

                <p>
                  Review recurring
                  3-day and 5-day care
                  requests before they
                  become active.
                </p>
              </div>
            </div>

            {rows.length === 0 ? (
              <div className="panel">
                There are no contract
                requests waiting for
                review.
              </div>
            ) : null}

            {rows.map((row) => (
              <section
                className="panel"
                key={row.id}
              >
                <div className="section-heading">
                  <div>
                    <h2>
                      {row.recipientName}
                    </h2>

                    <p>
                      {row.publicCode}
                      {' · '}
                      {row.serviceType.replaceAll(
                        '_',
                        ' ',
                      )}
                    </p>
                  </div>

                  <strong>
                    {row.pricingSnapshot
                      ? `${
                          row
                            .pricingSnapshot
                            .currency
                        } ${row.pricingSnapshot.finalAmount.toLocaleString()}`
                      : 'Pricing unavailable'}
                  </strong>
                </div>

                <p>
                  {row.frequency ===
                  'THREE_DAYS_WEEK'
                    ? '3 days each week'
                    : '5 days each week'}

                  {' · '}

                  {new Date(
                    row.startDate,
                  ).toLocaleDateString(
                    'en-UG',
                    {
                      timeZone:
                        'Africa/Kampala',
                    },
                  )}

                  {' – '}

                  {new Date(
                    row.endDate,
                  ).toLocaleDateString(
                    'en-UG',
                    {
                      timeZone:
                        'Africa/Kampala',
                    },
                  )}
                </p>

                <p>
                  Same caretaker
                  continuity:{' '}
                  {row.sameCaretakerPreferred
                    ? 'Preferred'
                    : 'Not required'}
                </p>

                <p>
                  {row.scheduleDays
                    .map(
                      (day) =>
                        `${
                          day
                            .dayOfWeek[0]
                        }${day.dayOfWeek
                          .slice(1)
                          .toLowerCase()} ${
                          day.startTime
                        }`,
                    )
                    .join(' · ')}
                </p>

                <p>
                  Activities:{' '}
                  {(row.activityNames ??
                    []).join(', ') ||
                    'None specified'}
                </p>

                <div className="button-row">
                  <button
                    disabled={
                      busy === row.id
                    }
                    onClick={() =>
                      void review(
                        row.id,
                        true,
                      )
                    }
                  >
                    Approve & Start
                    Matching
                  </button>

                  <button
                    className="secondary-button"
                    disabled={
                      busy === row.id
                    }
                    onClick={() =>
                      void review(
                        row.id,
                        false,
                      )
                    }
                  >
                    Reject
                  </button>
                </div>
              </section>
            ))}
          </section>
        ) : null}
      </div>
    </StaffShell>
  );
}