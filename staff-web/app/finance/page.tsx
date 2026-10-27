// CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
// CARETAKE_STAFF_PAYOUT_DESTINATION_VERIFICATION_V1
// CARETAKE_STAFF_PAYOUT_ELIGIBILITY_UI_V1_2
// CARETAKE_PRICING_BACKBONE_V2_1
'use client';

import {
  useState,
} from 'react';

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

import {
  postJson,
} from '@/lib/api';

import type {
  ApiEnvelope,
} from '@/types/staff';

type FinanceQueue = {
  disputes: Array<Record<string, unknown>>;
  overdueCommission: Array<Record<string, unknown>>;
  pendingTransactions: Array<Record<string, unknown>>;
};

type PendingPayoutDestination = {
  id: string;

  type:
    | 'MOBILE_MONEY'
    | 'BANK';

  status: string;
  currency: string;

  mobileMoneyProvider?:
    string | null;

  mobileMoneyNumber?:
    string | null;

  mobileMoneyName?:
    string | null;

  bankName?:
    string | null;

  bankCode?:
    string | null;

  bankBranchCode?:
    string | null;

  bankAccountNumber?:
    string | null;

  bankAccountName?:
    string | null;

  caretaker?: {
    publicCode?: string;

    user?: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      email?: string;
    };
  };
};

type Supplement = {
  id: string;
  status: string;
  currency: string;
  grossAmount: number;
  caretakeFeeAmount: number;
  netPayoutAmount: number;
  reason: string;

  releaseEligible:
    boolean;

  releaseEligibleAt?:
    string | null;
};

type ContractPayout = {
  id: string;
  status: string;

  payoutCadence:
    | 'AFTER_EACH_SESSION'
    | 'WEEKLY';

  releaseEligible:
    boolean;

  releaseEligibleAt?:
    string | null;

  currency: string;

  baseGrossAmount: number;
  overtimeGrossAmount: number;
  grossAmount: number;

  caretakeFeeAmount: number;
  netPayoutAmount: number;

  caretaker?: {
    publicCode?: string;
    user?: {
      firstName?: string;
      lastName?: string;
    };
  };

  contract?: {
    publicCode?: string;
    serviceType?: string;
  };

  contractSession?: {
    serviceDate?: string;
    scheduledStartAt?: string;
  };

  supplements?: Supplement[];
};

function money(
  amount: number,
  currency = 'UGX',
) {
  return `${currency} ${Number(
    amount || 0,
  ).toLocaleString()}`;
}

/*
 * CARETAKE_STAFF_PAYOUT_ELIGIBILITY_UI_V1_2
 */
function payoutCadenceLabel(
  cadence:
    ContractPayout['payoutCadence'],
) {
  return cadence ===
    'AFTER_EACH_SESSION'
    ? 'After each session'
    : 'Weekly';
}

function formatReleaseEligibleAt(
  value?:
    string | null,
) {
  if (!value) {
    return 'Not available';
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return 'Not available';
  }

  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',

      weekday:
        'short',

      day:
        'numeric',

      month:
        'short',

      hour:
        'numeric',

      minute:
        '2-digit',
    },
  ).format(date);
}

export default function FinancePage() {
  const queueHook =
    useApiData<
      ApiEnvelope<FinanceQueue>
    >(
      '/staff/finance',
    );

  const payoutHook =
    useApiData<
      ApiEnvelope<ContractPayout[]>
    >(
      '/staff/finance/contract-payouts',
    );

  const payoutDestinationHook =
    useApiData<
      ApiEnvelope<
        PendingPayoutDestination[]
      >
    >(
      '/staff/finance/payout-destinations/pending',
    );

  const [busy, setBusy] =
    useState<string | null>(
      null,
    );

  const [actionError, setActionError] =
    useState('');

  const [
    rejectionReasons,
    setRejectionReasons,
  ] =
    useState<
      Record<
        string,
        string
      >
    >({});

  async function action(
    key: string,
    url: string,
    body:
      Record<
        string,
        unknown
      > = {},
  ) {
    if (busy) {
      return;
    }

    setBusy(
      key,
    );

    setActionError(
      '',
    );

    try {
      await postJson(
        url,
        body,
      );

      await Promise.all([
        queueHook.reload(),
        payoutHook.reload(),
        payoutDestinationHook.reload(),
      ]);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'The finance action could not be completed.',
      );
    } finally {
      setBusy(
        null,
      );
    }
  }

  const queue =
    queueHook.data?.data;

  const payouts =
    payoutHook.data?.data ??
    [];

  const pendingPayoutDestinations =
    payoutDestinationHook
      .data?.data ??
    [];

  return (
    <StaffShell
      title="Finance"
      subtitle="See what the client paid, what CareTake retains, and what the caretaker receives."
    >
      <div className="stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>How commission flows</h2>
              <p className="muted">
                Gross care amount is the service value before CareTake's fee. CareTake fee is the commission retained by the platform. Net payout is what the caretaker receives. Transport support is accounted for separately from commission.
              </p>
            </div>
          </div>
        </section>

        {actionError ? (
          <section
            className="panel"
            role="alert"
          >
            <strong>
              Finance action failed
            </strong>

            <p className="muted">
              {actionError}
            </p>
          </section>
        ) : null}

        <DataState
          loading={
            payoutDestinationHook.loading
          }
          error={
            payoutDestinationHook.error
          }
        >
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>
                  Payout destinations awaiting verification
                </h2>

                <p className="muted">
                  Review the destination details before allowing CareTake to use them for contract payouts.
                </p>
              </div>

              <span className="count-pill">
                {pendingPayoutDestinations.length}
              </span>
            </div>

            {!pendingPayoutDestinations.length ? (
              <p className="muted">
                No payout destinations are waiting for verification.
              </p>
            ) : (
              <div className="queue-list">
                {pendingPayoutDestinations.map(
                  destination => {
                    const ready =
                      destination.type ===
                        'BANK'
                        ? Boolean(
                            destination.bankName?.trim() &&
                            destination.bankCode?.trim() &&
                            destination.bankBranchCode?.trim() &&
                            destination.bankAccountNumber?.trim() &&
                            destination.bankAccountName?.trim(),
                          )
                        : Boolean(
                            destination.mobileMoneyProvider &&
                            destination.mobileMoneyNumber?.trim() &&
                            destination.mobileMoneyName?.trim(),
                          );

                    const caretakerName =
                      [
                        destination.caretaker
                          ?.user
                          ?.firstName,
                        destination.caretaker
                          ?.user
                          ?.lastName,
                      ]
                        .filter(Boolean)
                        .join(' ') ||
                      destination.caretaker
                        ?.publicCode ||
                      'Caretaker';

                    const key =
                      'destination:' +
                      destination.id;

                    const rejectionReason =
                      rejectionReasons[
                        destination.id
                      ] ??
                      '';

                    const canReject =
                      rejectionReason
                        .trim()
                        .length >=
                      3;

                    return (
                      <div
                        className="queue-row"
                        key={
                          destination.id
                        }
                        style={{
                          alignItems:
                            'flex-start',
                        }}
                      >
                        <div
                          style={{
                            flex: 1,
                            minWidth: 280,
                          }}
                        >
                          <strong>
                            {caretakerName}
                          </strong>

                          <div className="muted">
                            {destination.type ===
                              'BANK'
                              ? 'Bank account'
                              : 'Mobile Money'}
                            {' · '}
                            {destination.currency}
                          </div>

                          {destination.type ===
                          'BANK' ? (
                            <div
                              style={{
                                marginTop:
                                  8,
                              }}
                            >
                              <div className="muted">
                                Bank:{' '}
                                {destination.bankName ||
                                  'Missing'}
                              </div>

                              <div className="muted">
                                Bank code:{' '}
                                {destination.bankCode ||
                                  'Missing'}
                              </div>

                              <div className="muted">
                                Branch code:{' '}
                                {destination.bankBranchCode ||
                                  'Missing'}
                              </div>

                              <div className="muted">
                                Account number:{' '}
                                {destination.bankAccountNumber ||
                                  'Missing'}
                              </div>

                              <div className="muted">
                                Account name:{' '}
                                {destination.bankAccountName ||
                                  'Missing'}
                              </div>
                            </div>
                          ) : (
                            <div
                              style={{
                                marginTop:
                                  8,
                              }}
                            >
                              <div className="muted">
                                Provider:{' '}
                                {destination.mobileMoneyProvider ||
                                  'Missing'}
                              </div>

                              <div className="muted">
                                Number:{' '}
                                {destination.mobileMoneyNumber ||
                                  'Missing'}
                              </div>

                              <div className="muted">
                                Account name:{' '}
                                {destination.mobileMoneyName ||
                                  'Missing'}
                              </div>
                            </div>
                          )}

                          {!ready ? (
                            <div
                              className="muted"
                              style={{
                                marginTop:
                                  8,
                              }}
                            >
                              Cannot verify until all required destination details are present.
                            </div>
                          ) : null}
                        </div>

                        <StatusBadge
                          value={
                            destination.status
                          }
                        />

                        <div
                          style={{
                            minWidth:
                              240,
                          }}
                        >
                          <input
                            type="text"
                            value={
                              rejectionReason
                            }
                            maxLength={
                              1000
                            }
                            placeholder="Reason required to reject"
                            onChange={
                              event =>
                                setRejectionReasons(
                                  current => ({
                                    ...current,

                                    [destination.id]:
                                      event.target.value,
                                  }),
                                )
                            }
                            style={{
                              width:
                                '100%',
                              marginBottom:
                                8,
                            }}
                          />

                          <div className="button-row">
                            <button
                              type="button"
                              disabled={
                                busy !==
                                  null ||
                                !ready
                              }
                              onClick={() =>
                                void action(
                                  key,
                                  '/staff/finance/payout-destinations/' +
                                    destination.id +
                                    '/verify',
                                )
                              }
                            >
                              {busy === key
                                ? 'Working...'
                                : 'Verify'}
                            </button>

                            <button
                              type="button"
                              className="secondary-button"
                              disabled={
                                busy !==
                                  null ||
                                !canReject
                              }
                              onClick={() =>
                                void action(
                                  'reject:' +
                                    destination.id,
                                  '/staff/finance/payout-destinations/' +
                                    destination.id +
                                    '/reject',
                                  {
                                    reason:
                                      rejectionReason.trim(),
                                  },
                                )
                              }
                            >
                              {busy ===
                              'reject:' +
                                destination.id
                                ? 'Rejecting...'
                                : 'Reject'}
                            </button>
                          </div>

                          {!canReject ? (
                            <div className="muted">
                              Enter at least 3 characters to reject.
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            )}
          </section>
        </DataState>

        <DataState
          loading={
            payoutHook.loading
          }
          error={
            payoutHook.error
          }
        >
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>
                  Contract payouts
                </h2>

                <p className="muted">
                  CareTake → caretaker movements. Provider transfer execution remains environment-gated.
                </p>
              </div>

              <span className="count-pill">
                {payouts.length}
              </span>
            </div>

            {!payouts.length ? (
              <p className="muted">
                No contract payouts yet.
              </p>
            ) : (
              <div className="queue-list">
                {payouts.map(
                  payout => (
                    <div
                      className="queue-row"
                      key={payout.id}
                      style={{
                        alignItems:
                          'flex-start',
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          minWidth: 250,
                        }}
                      >
                        <strong>
                          {payout.contract
                            ?.publicCode ??
                            'Contract'}
                        </strong>

                        <div className="muted">
                          {[
                            payout.caretaker
                              ?.user
                              ?.firstName,
                            payout.caretaker
                              ?.user
                              ?.lastName,
                          ]
                            .filter(Boolean)
                            .join(' ') ||
                            payout.caretaker
                              ?.publicCode ||
                            'Caretaker'}
                        </div>

                        <div className="muted">
                          Net{' '}
                          {money(
                            payout.netPayoutAmount,
                            payout.currency,
                          )}
                        </div>

                        <div className="muted">
                          Gross{' '}
                          {money(
                            payout.grossAmount,
                            payout.currency,
                          )}
                          {' · '}
                          fee{' '}
                          {money(
                            payout.caretakeFeeAmount,
                            payout.currency,
                          )}
                        </div>

                        <div className="muted">
                          Payout timing:{' '}
                          {payoutCadenceLabel(
                            payout.payoutCadence,
                          )}
                        </div>

                        {payout.status ===
                          'EARNED' &&
                        payout.payoutCadence ===
                          'WEEKLY' ? (
                          <div className="muted">
                            {payout.releaseEligible
                              ? 'Eligible for release now'
                              : `Eligible ${formatReleaseEligibleAt(
                                  payout.releaseEligibleAt,
                                )}`}
                          </div>
                        ) : null}
                      </div>

                      <StatusBadge
                        value={
                          payout.status
                        }
                      />

                      <PayoutActions
                        id={payout.id}
                        status={payout.status}
                        releaseEligible={
                          payout.releaseEligible
                        }
                        releaseEligibleAt={
                          payout.releaseEligibleAt
                        }
                        busy={busy}
                        prefix="base"
                        onAction={
                          action
                        }
                      />

                      {payout.supplements
                        ?.length ? (
                        <div
                          style={{
                            width:
                              '100%',
                            marginTop:
                              12,
                          }}
                        >
                          <strong>
                            Supplemental movements
                          </strong>

                          <div className="queue-list">
                            {payout.supplements.map(
                              supplement => (
                                <div
                                  className="queue-row"
                                  key={
                                    supplement.id
                                  }
                                >
                                  <div>
                                    <strong>
                                      {supplement.reason ===
                                      'LATE_OVERTIME'
                                        ? 'Late overtime'
                                        : supplement.reason}
                                    </strong>

                                    <div className="muted">
                                      Net{' '}
                                      {money(
                                        supplement.netPayoutAmount,
                                        supplement.currency,
                                      )}
                                    </div>

                                    {supplement.status ===
                                      'EARNED' &&
                                    payout.payoutCadence ===
                                      'WEEKLY' ? (
                                      <div className="muted">
                                        {supplement.releaseEligible
                                          ? 'Eligible for release now'
                                          : `Eligible ${formatReleaseEligibleAt(
                                              supplement.releaseEligibleAt,
                                            )}`}
                                      </div>
                                    ) : null}
                                  </div>

                                  <StatusBadge
                                    value={
                                      supplement.status
                                    }
                                  />

                                  <PayoutActions
                                    id={
                                      supplement.id
                                    }
                                    status={
                                      supplement.status
                                    }
                                    releaseEligible={
                                      supplement.releaseEligible
                                    }
                                    releaseEligibleAt={
                                      supplement.releaseEligibleAt
                                    }
                                    busy={
                                      busy
                                    }
                                    prefix="supplement"
                                    onAction={
                                      action
                                    }
                                  />
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        </DataState>

        <DataState
          loading={
            queueHook.loading
          }
          error={
            queueHook.error
          }
        >
          {queue ? (
            <>
              <FinancePanel
                title="Physical payment disputes"
                rows={
                  queue.disputes
                }
              />

              <FinancePanel
                title="Overdue/disputed commission"
                rows={
                  queue.overdueCommission
                }
              />

              <FinancePanel
                title="Pending transaction verification"
                rows={
                  queue.pendingTransactions
                }
              />
            </>
          ) : null}
        </DataState>
      </div>
    </StaffShell>
  );
}

function PayoutActions({
  id,
  status,
  releaseEligible,
  releaseEligibleAt,
  busy,
  prefix,
  onAction,
}: {
  id: string;
  status: string;

  releaseEligible:
    boolean;

  releaseEligibleAt?:
    string | null;

  busy: string | null;
  prefix:
    | 'base'
    | 'supplement';
  onAction: (
    key: string,
    url: string,
  ) => Promise<void>;
}) {
  const base =
    prefix ===
    'base'
      ? `/staff/finance/contract-payouts/${id}`
      : `/staff/finance/contract-payouts/supplements/${id}`;

  const key =
    `${prefix}:${id}`;

  const disabled =
    busy !==
    null;

  if (
    status ===
    'EARNED'
  ) {
    if (
      !releaseEligible
    ) {
      return (
        <div>
          <button
            type="button"
            disabled
          >
            Release
          </button>

          <div className="muted">
            {releaseEligibleAt
              ? `Available ${formatReleaseEligibleAt(
                  releaseEligibleAt,
                )}`
              : 'Not eligible yet'}
          </div>
        </div>
      );
    }

    return (
      <button
        type="button"
        disabled={
          disabled
        }
        onClick={() =>
          void onAction(
            key,
            `${base}/release`,
          )
        }
      >
        {busy === key
          ? 'Working...'
          : 'Release'}
      </button>
    );
  }

  if (
    status ===
    'PROCESSING'
  ) {
    return (
      <div className="button-row">
        <button
          type="button"
          disabled={
            disabled
          }
          onClick={() =>
            void onAction(
              key,
              `${base}/submit`,
            )
          }
        >
          Submit transfer
        </button>

        <button
          type="button"
          className="secondary-button"
          disabled={
            disabled
          }
          onClick={() =>
            void onAction(
              key,
              `${base}/reconcile`,
            )
          }
        >
          Reconcile
        </button>
      </div>
    );
  }

  if (
    status ===
    'FAILED'
  ) {
    return (
      <div className="button-row">
        <button
          type="button"
          className="secondary-button"
          disabled={
            disabled
          }
          onClick={() =>
            void onAction(
              key,
              `${base}/reconcile`,
            )
          }
        >
          Reconcile
        </button>

        <button
          type="button"
          disabled={
            disabled
          }
          onClick={() =>
            void onAction(
              key,
              `${base}/retry`,
            )
          }
        >
          Safe retry
        </button>
      </div>
    );
  }

  return null;
}

function FinancePanel({
  title,
  rows,
}: {
  title: string;
  rows:
    Array<
      Record<
        string,
        unknown
      >
    >;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>
          {title}
        </h2>

        <span className="count-pill">
          {rows.length}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="muted">
          No items in this queue.
        </p>
      ) : (
        <div className="queue-list">
          {rows.map(
            row => (
              <div
                className="queue-row"
                key={
                  String(
                    row.id,
                  )
                }
              >
                <code>
                  {String(
                    row.id,
                  )}
                </code>

                {'status' in row ? (
                  <StatusBadge
                    value={
                      String(
                        row.status,
                      )
                    }
                  />
                ) : null}

                {'amountDue' in row ? (
                  <strong>
                    {String(
                      row.currency ??
                      'UGX',
                    )}{' '}
                    {Number(
                      row.amountDue,
                    ).toLocaleString()}
                  </strong>
                ) : null}

                {'declaredAmount' in row ? (
                  <strong>
                    UGX{' '}
                    {Number(
                      row.declaredAmount,
                    ).toLocaleString()}
                  </strong>
                ) : null}

                {'amount' in row ? (
                  <strong>
                    {String(
                      row.currency ??
                      'UGX',
                    )}{' '}
                    {Number(
                      row.amount,
                    ).toLocaleString()}
                  </strong>
                ) : null}
              </div>
            ),
          )}
        </div>
      )}
    </section>
  );
}
