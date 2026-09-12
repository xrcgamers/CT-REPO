'use client';

import {
  AlertCircle,
  CheckCircle2,
  History,
  Loader2,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { DataState } from '@/components/data-state';
import { StaffShell } from '@/components/staff-shell';
import { StatusBadge } from '@/components/status-badge';
import { apiFetch, postJson } from '@/lib/api';
import { getStaffSession } from '@/lib/auth';

type PricingPolicyStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'RETIRED';

type DistanceBand = {
  minDistanceKm: number;
  maxDistanceKm: number;
  clientTransportAmount: number;
  caretakeTransportSubsidy: number;
  caretakerTransportAllowance: number;
};

type DistanceAllowanceRules = {
  model: 'DISTANCE_ALLOWANCE_V1';
  maxMatchingDistanceKm: number;
  caretakerOfferTimeoutSeconds: number;
  clientSearchCycleSeconds: number;
  bands: DistanceBand[];
};

type ContractPricingRules = {
  model: 'CONTRACT_PRICING_V1';

  durations: {
    ONE_MONTH: boolean;
    TWO_MONTHS: boolean;
    THREE_MONTHS: boolean;
  };

  frequencies: {
    THREE_DAYS_WEEK: boolean;
    FIVE_DAYS_WEEK: boolean;
  };
};

type FinanceSettlementRules = {
  thresholdAmount: number;
  settlementDeadlineDays: number;
  gracePeriodDays: number;
  restrictMatchingWhenOverdue: boolean;
};

type PricingPolicy = {
  id: string;
  version: number;
  status: PricingPolicyStatus;

  currency: string;

  standardHourlyRate: number;
  minimumBookingMinutes: number;

  threeDayWeeklyRate: number;
  fiveDayWeeklyRate: number;

  contractMinimumDailyMinutes: number;

  normalPaidDailyMinutes: number;

  freeDailyThresholdMinutes: number;

  contractOvertimeHourlyRate:
    number | null;

  contractPricingRules:
    ContractPricingRules |
    Record<string, unknown> |
    null;

  commissionPercent:
    string | number | null;

  effectiveFrom:
    string | null;

  effectiveUntil:
    string | null;

  notes:
    string | null;

  transportPricingRules:
    DistanceAllowanceRules |
    Record<string, unknown> |
    null;

  financeSettlementRules?:
    FinanceSettlementRules |
    null;

  createdAt: string;
  updatedAt: string;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type DraftForm = {
  currency: string;

  standardHourlyRate: string;
  minimumBookingMinutes: string;

  threeDayWeeklyRate: string;
  fiveDayWeeklyRate: string;

  contractMinimumDailyMinutes: string;

  normalPaidDailyMinutes: string;
  freeDailyThresholdMinutes: string;

  contractOvertimeHourlyRate: string;

  commissionPercent: string;

  contractOneMonthEnabled: boolean;
  contractTwoMonthsEnabled: boolean;
  contractThreeMonthsEnabled: boolean;

  contractThreeDaysEnabled: boolean;
  contractFiveDaysEnabled: boolean;

  band3to6: string;
  band6to10: string;
  band10to15: string;

  settlementThresholdAmount: string;
  settlementDeadlineDays: string;
  settlementGracePeriodDays: string;

  restrictMatchingWhenOverdue: boolean;

  notes: string;
};

const FIXED_NEARBY_ALLOWANCE =
  2000;

const MAX_DISTANCE_KM =
  15;

const OFFER_TIMEOUT_SECONDS =
  60;

const SEARCH_CYCLE_SECONDS =
  300;

const DEFAULT_CONTRACT_RULES:
  ContractPricingRules = {
    model:
      'CONTRACT_PRICING_V1',

    durations: {
      ONE_MONTH:
        true,

      TWO_MONTHS:
        true,

      THREE_MONTHS:
        true,
    },

    frequencies: {
      THREE_DAYS_WEEK:
        true,

      FIVE_DAYS_WEEK:
        true,
    },
  };

const emptyForm: DraftForm = {
  currency:
    'UGX',

  standardHourlyRate:
    '',

  minimumBookingMinutes:
    '',

  threeDayWeeklyRate:
    '',

  fiveDayWeeklyRate:
    '',

  contractMinimumDailyMinutes:
    '',

  normalPaidDailyMinutes:
    '',

  freeDailyThresholdMinutes:
    '',

  contractOvertimeHourlyRate:
    '',

  commissionPercent:
    '',

  contractOneMonthEnabled:
    true,

  contractTwoMonthsEnabled:
    true,

  contractThreeMonthsEnabled:
    true,

  contractThreeDaysEnabled:
    true,

  contractFiveDaysEnabled:
    true,

  band3to6:
    '',

  band6to10:
    '',

  band10to15:
    '',

  settlementThresholdAmount:
    '50000',

  settlementDeadlineDays:
    '7',

  settlementGracePeriodDays:
    '2',

  restrictMatchingWhenOverdue:
    true,

  notes:
    '',
};

function asDistanceRules(
  value:
    PricingPolicy['transportPricingRules'],
): DistanceAllowanceRules | null {
  if (
    !value ||
    typeof value !==
      'object'
  ) {
    return null;
  }

  const candidate =
    value as
      Partial<DistanceAllowanceRules>;

  return (
    candidate.model ===
      'DISTANCE_ALLOWANCE_V1' &&
    Array.isArray(
      candidate.bands,
    )
  )
    ? candidate as
        DistanceAllowanceRules
    : null;
}

function asContractRules(
  value:
    PricingPolicy['contractPricingRules'],
): ContractPricingRules {
  /*
   * Existing policies created before this JSON field
   * existed retain the original MVP1 offerings.
   */
  if (
    !value ||
    typeof value !==
      'object'
  ) {
    return DEFAULT_CONTRACT_RULES;
  }

  const candidate =
    value as
      Partial<ContractPricingRules>;

  if (
    candidate.model !==
      'CONTRACT_PRICING_V1' ||
    !candidate.durations ||
    !candidate.frequencies
  ) {
    return DEFAULT_CONTRACT_RULES;
  }

  return {
    model:
      'CONTRACT_PRICING_V1',

    durations: {
      ONE_MONTH:
        candidate
          .durations
          .ONE_MONTH !==
        false,

      TWO_MONTHS:
        candidate
          .durations
          .TWO_MONTHS !==
        false,

      THREE_MONTHS:
        candidate
          .durations
          .THREE_MONTHS !==
        false,
    },

    frequencies: {
      THREE_DAYS_WEEK:
        candidate
          .frequencies
          .THREE_DAYS_WEEK !==
        false,

      FIVE_DAYS_WEEK:
        candidate
          .frequencies
          .FIVE_DAYS_WEEK !==
        false,
    },
  };
}

function bandClientAmount(
  rules:
    DistanceAllowanceRules |
    null,

  maxDistanceKm:
    number,
) {
  const band =
    rules?.bands.find(
      item =>
        item.maxDistanceKm ===
        maxDistanceKm,
    );

  return band
    ? String(
        band.clientTransportAmount,
      )
    : '';
}

function nonNegativeInteger(
  value:
    string,
) {
  if (
    value.trim() ===
    ''
  ) {
    return false;
  }

  const number =
    Number(value);

  return (
    Number.isInteger(
      number,
    ) &&
    number >= 0
  );
}

export default function PricingPage() {
  const session =
    getStaffSession();

  const isAdmin =
    session?.user.role ===
      'ADMIN' ||
    session?.user.role ===
      'SUPER_ADMIN';

  const canManage =
    session?.user.role ===
      'SUPER_ADMIN' ||
    (
      isAdmin &&
      (
        session?.user.permissions ??
        []
      ).includes(
        'PRICING_MANAGE',
      )
    );

  const [
    policies,
    setPolicies,
  ] =
    useState<PricingPolicy[]>(
      [],
    );

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState('');

  const [
    form,
    setForm,
  ] =
    useState<DraftForm>(
      emptyForm,
    );

  const [
    formOpen,
    setFormOpen,
  ] =
    useState(false);

  const [
    submitting,
    setSubmitting,
  ] =
    useState(false);

  const [
    activatingId,
    setActivatingId,
  ] =
    useState<
      string | null
    >(null);

  const [
    success,
    setSuccess,
  ] =
    useState('');

  const activePolicy =
    useMemo(
      () =>
        policies.find(
          policy =>
            policy.status ===
            'ACTIVE',
        ) ??
        null,

      [
        policies,
      ],
    );

  const loadPolicies =
    useCallback(
      async () => {
        if (!canManage) {
          setLoading(
            false,
          );

          return;
        }

        setLoading(
          true,
        );

        setError(
          '',
        );

        try {
          const response =
            await apiFetch<
              ApiEnvelope<
                PricingPolicy[]
              >
            >(
              '/staff/pricing',
            );

          setPolicies(
            response.data,
          );
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load pricing policies',
          );
        } finally {
          setLoading(
            false,
          );
        }
      },

      [
        canManage,
      ],
    );

  useEffect(
    () => {
      void loadPolicies();
    },
    [
      loadPolicies,
    ],
  );

  function openDraftForm() {
    if (
      activePolicy
    ) {
      const distanceRules =
        asDistanceRules(
          activePolicy
            .transportPricingRules,
        );

      const contractRules =
        asContractRules(
          activePolicy
            .contractPricingRules,
        );

      setForm({
        currency:
          activePolicy.currency,

        standardHourlyRate:
          String(
            activePolicy
              .standardHourlyRate,
          ),

        minimumBookingMinutes:
          String(
            activePolicy
              .minimumBookingMinutes,
          ),

        threeDayWeeklyRate:
          String(
            activePolicy
              .threeDayWeeklyRate,
          ),

        fiveDayWeeklyRate:
          String(
            activePolicy
              .fiveDayWeeklyRate,
          ),

        contractMinimumDailyMinutes:
          String(
            activePolicy
              .contractMinimumDailyMinutes,
          ),

        normalPaidDailyMinutes:
          String(
            activePolicy
              .normalPaidDailyMinutes,
          ),

        freeDailyThresholdMinutes:
          String(
            activePolicy
              .freeDailyThresholdMinutes,
          ),

        contractOvertimeHourlyRate:
          activePolicy
            .contractOvertimeHourlyRate ===
          null
            ? ''
            : String(
                activePolicy
                  .contractOvertimeHourlyRate,
              ),

        commissionPercent:
          activePolicy
            .commissionPercent ===
          null
            ? ''
            : String(
                activePolicy
                  .commissionPercent,
              ),

        contractOneMonthEnabled:
          contractRules
            .durations
            .ONE_MONTH,

        contractTwoMonthsEnabled:
          contractRules
            .durations
            .TWO_MONTHS,

        contractThreeMonthsEnabled:
          contractRules
            .durations
            .THREE_MONTHS,

        contractThreeDaysEnabled:
          contractRules
            .frequencies
            .THREE_DAYS_WEEK,

        contractFiveDaysEnabled:
          contractRules
            .frequencies
            .FIVE_DAYS_WEEK,

        band3to6:
          bandClientAmount(
            distanceRules,
            6,
          ),

        band6to10:
          bandClientAmount(
            distanceRules,
            10,
          ),

        band10to15:
          bandClientAmount(
            distanceRules,
            15,
          ),

        settlementThresholdAmount:
          String(
            activePolicy
              .financeSettlementRules
              ?.thresholdAmount ??
            50000,
          ),

        settlementDeadlineDays:
          String(
            activePolicy
              .financeSettlementRules
              ?.settlementDeadlineDays ??
            7,
          ),

        settlementGracePeriodDays:
          String(
            activePolicy
              .financeSettlementRules
              ?.gracePeriodDays ??
            2,
          ),

        restrictMatchingWhenOverdue:
          activePolicy
            .financeSettlementRules
            ?.restrictMatchingWhenOverdue !==
          false,

        notes:
          '',
      });
    } else {
      setForm({
        ...emptyForm,
      });
    }

    setError(
      '',
    );

    setSuccess(
      '',
    );

    setFormOpen(
      true,
    );
  }

  function updateField<
    K extends keyof DraftForm
  >(
    field:
      K,

    value:
      DraftForm[K],
  ) {
    setForm(
      current => ({
        ...current,
        [field]:
          value,
      }),
    );
  }

  const formError =
    useMemo(
      () => {
        if (
          form.currency
            .trim()
            .length !==
          3
        ) {
          return 'Currency must be a 3-letter code.';
        }

        if (
          !form.contractOneMonthEnabled &&
          !form.contractTwoMonthsEnabled &&
          !form.contractThreeMonthsEnabled
        ) {
          return 'Enable at least one contract duration.';
        }

        if (
          !form.contractThreeDaysEnabled &&
          !form.contractFiveDaysEnabled
        ) {
          return 'Enable at least one contract weekly schedule.';
        }

        const requiredPositive:
          Array<
            [
              keyof DraftForm,
              string,
            ]
          > = [
            [
              'standardHourlyRate',
              'Hourly rate',
            ],

            [
              'minimumBookingMinutes',
              'Minimum booking duration',
            ],

            [
              'threeDayWeeklyRate',
              '3-day weekly rate',
            ],

            [
              'fiveDayWeeklyRate',
              '5-day weekly rate',
            ],

            [
              'contractMinimumDailyMinutes',
              'Contract minimum daily minutes',
            ],

            [
              'normalPaidDailyMinutes',
              'Normal paid daily minutes',
            ],

            [
              'freeDailyThresholdMinutes',
              'Free daily threshold',
            ],
          ];

        for (
          const [
            field,
            label,
          ]
          of requiredPositive
        ) {
          const value =
            Number(
              form[field],
            );

          if (
            !Number.isInteger(
              value,
            ) ||
            value <= 0
          ) {
            return `${label} must be a positive whole number.`;
          }
        }

        if (
          form.contractOvertimeHourlyRate &&
          (
            !Number.isInteger(
              Number(
                form.contractOvertimeHourlyRate,
              ),
            ) ||
            Number(
              form.contractOvertimeHourlyRate,
            ) <= 0
          )
        ) {
          return 'Overtime hourly rate must be a positive whole number.';
        }

        if (
          form.commissionPercent
        ) {
          const commission =
            Number(
              form.commissionPercent,
            );

          if (
            Number.isNaN(
              commission,
            ) ||
            commission < 0 ||
            commission > 100
          ) {
            return 'Commission must be between 0 and 100%.';
          }
        }

        if (
          Number(
            form.contractMinimumDailyMinutes,
          ) >
          Number(
            form.normalPaidDailyMinutes,
          )
        ) {
          return 'Contract minimum daily minutes cannot exceed normal paid daily minutes.';
        }

        if (
          Number(
            form.normalPaidDailyMinutes,
          ) >
          Number(
            form.freeDailyThresholdMinutes,
          )
        ) {
          return 'Normal paid daily minutes cannot exceed the free daily threshold.';
        }

        for (
          const [
            value,
            label,
          ]
          of [
            [
              form.band3to6,
              '>3–6 km client transport amount',
            ],

            [
              form.band6to10,
              '>6–10 km client transport amount',
            ],

            [
              form.band10to15,
              '>10–15 km client transport amount',
            ],
          ] as const
        ) {
          if (
            !nonNegativeInteger(
              value,
            )
          ) {
            return `${label} must be a non-negative whole UGX amount.`;
          }
        }

        if (
          !nonNegativeInteger(
            form.settlementThresholdAmount,
          )
        ) {
          return 'Commission restriction threshold must be a non-negative whole UGX amount.';
        }

        const deadline =
          Number(
            form.settlementDeadlineDays,
          );

        if (
          !Number.isInteger(
            deadline,
          ) ||
          deadline < 1 ||
          deadline > 30
        ) {
          return 'Settlement deadline must be between 1 and 30 days.';
        }

        const grace =
          Number(
            form.settlementGracePeriodDays,
          );

        if (
          !Number.isInteger(
            grace,
          ) ||
          grace < 0 ||
          grace > 30
        ) {
          return 'Settlement grace period must be between 0 and 30 days.';
        }

        return '';
      },

      [
        form,
      ],
    );

  async function createDraft(
    event:
      FormEvent,
  ) {
    event.preventDefault();

    if (
      formError ||
      submitting
    ) {
      return;
    }

    setSubmitting(
      true,
    );

    setError(
      '',
    );

    setSuccess(
      '',
    );

    const fartherBand = (
      minDistanceKm:
        number,

      maxDistanceKm:
        number,

      value:
        string,
    ): DistanceBand => {
      const amount =
        Number(value);

      return {
        minDistanceKm,

        maxDistanceKm,

        clientTransportAmount:
          amount,

        caretakeTransportSubsidy:
          0,

        caretakerTransportAllowance:
          amount,
      };
    };

    const transportPricingRules:
      DistanceAllowanceRules = {
        model:
          'DISTANCE_ALLOWANCE_V1',

        maxMatchingDistanceKm:
          MAX_DISTANCE_KM,

        caretakerOfferTimeoutSeconds:
          OFFER_TIMEOUT_SECONDS,

        clientSearchCycleSeconds:
          SEARCH_CYCLE_SECONDS,

        bands: [
          {
            minDistanceKm:
              0,

            maxDistanceKm:
              3,

            clientTransportAmount:
              0,

            caretakeTransportSubsidy:
              FIXED_NEARBY_ALLOWANCE,

            caretakerTransportAllowance:
              FIXED_NEARBY_ALLOWANCE,
          },

          fartherBand(
            3,
            6,
            form.band3to6,
          ),

          fartherBand(
            6,
            10,
            form.band6to10,
          ),

          fartherBand(
            10,
            15,
            form.band10to15,
          ),
        ],
      };

    const contractPricingRules:
      ContractPricingRules = {
        model:
          'CONTRACT_PRICING_V1',

        durations: {
          ONE_MONTH:
            form.contractOneMonthEnabled,

          TWO_MONTHS:
            form.contractTwoMonthsEnabled,

          THREE_MONTHS:
            form.contractThreeMonthsEnabled,
        },

        frequencies: {
          THREE_DAYS_WEEK:
            form.contractThreeDaysEnabled,

          FIVE_DAYS_WEEK:
            form.contractFiveDaysEnabled,
        },
      };

    try {
      await postJson<
        ApiEnvelope<
          PricingPolicy
        >
      >(
        '/staff/pricing',
        {
          currency:
            form.currency
              .trim()
              .toUpperCase(),

          standardHourlyRate:
            Number(
              form.standardHourlyRate,
            ),

          minimumBookingMinutes:
            Number(
              form.minimumBookingMinutes,
            ),

          threeDayWeeklyRate:
            Number(
              form.threeDayWeeklyRate,
            ),

          fiveDayWeeklyRate:
            Number(
              form.fiveDayWeeklyRate,
            ),

          contractMinimumDailyMinutes:
            Number(
              form.contractMinimumDailyMinutes,
            ),

          contractPricingRules,

          normalPaidDailyMinutes:
            Number(
              form.normalPaidDailyMinutes,
            ),

          freeDailyThresholdMinutes:
            Number(
              form.freeDailyThresholdMinutes,
            ),

          ...(
            form.contractOvertimeHourlyRate
              ? {
                  contractOvertimeHourlyRate:
                    Number(
                      form.contractOvertimeHourlyRate,
                    ),
                }
              : {}
          ),

          ...(
            form.commissionPercent
              ? {
                  commissionPercent:
                    Number(
                      form.commissionPercent,
                    ),
                }
              : {}
          ),

          transportPricingRules,

          financeSettlementRules: {
            thresholdAmount:
              Number(
                form.settlementThresholdAmount,
              ),

            settlementDeadlineDays:
              Number(
                form.settlementDeadlineDays,
              ),

            gracePeriodDays:
              Number(
                form.settlementGracePeriodDays,
              ),

            restrictMatchingWhenOverdue:
              form.restrictMatchingWhenOverdue,
          },

          ...(
            form.notes.trim()
              ? {
                  notes:
                    form.notes.trim(),
                }
              : {}
          ),
        },
      );

      setSuccess(
        'New pricing draft created. Review it before activation.',
      );

      setFormOpen(
        false,
      );

      await loadPolicies();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create pricing draft',
      );
    } finally {
      setSubmitting(
        false,
      );
    }
  }

  async function activatePolicy(
    policy:
      PricingPolicy,
  ) {
    if (
      activatingId ||
      policy.status !==
        'DRAFT'
    ) {
      return;
    }

    const distanceRules =
      asDistanceRules(
        policy.transportPricingRules,
      );

    if (!distanceRules) {
      setError(
        `Pricing policy v${policy.version} uses the retired transport-mode format. Create a new distance-allowance draft before activation.`,
      );

      return;
    }

    const contractRules =
      asContractRules(
        policy.contractPricingRules,
      );

    const enabledDurations = [
      contractRules
        .durations
        .ONE_MONTH
        ? '1 month'
        : null,

      contractRules
        .durations
        .TWO_MONTHS
        ? '2 months'
        : null,

      contractRules
        .durations
        .THREE_MONTHS
        ? '3 months'
        : null,
    ]
      .filter(Boolean)
      .join(', ');

    const enabledSchedules = [
      contractRules
        .frequencies
        .THREE_DAYS_WEEK
        ? '3 days/week'
        : null,

      contractRules
        .frequencies
        .FIVE_DAYS_WEEK
        ? '5 days/week'
        : null,
    ]
      .filter(Boolean)
      .join(', ');

    const confirmed =
      window.confirm(
        [
          `Review and activate pricing policy v${policy.version}?`,
          '',
          `Contract durations: ${enabledDurations}`,
          `Contract schedules: ${enabledSchedules}`,
          '',
          'Confirm the care rates, contract offerings, commission, settlement controls and distance-band amounts before activation.',
          '',
          'This will retire the current active policy. Existing booking and contract pricing snapshots will not change.',
        ].join(
          '\n',
        ),
      );

    if (!confirmed) {
      return;
    }

    setActivatingId(
      policy.id,
    );

    setError(
      '',
    );

    setSuccess(
      '',
    );

    try {
      await postJson<
        ApiEnvelope<
          PricingPolicy
        >
      >(
        `/staff/pricing/${policy.id}/activate`,
        {},
      );

      setSuccess(
        `Pricing policy v${policy.version} is now active.`,
      );

      await loadPolicies();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to activate pricing policy',
      );
    } finally {
      setActivatingId(
        null,
      );
    }
  }

  if (!canManage) {
    return (
      <StaffShell
        title="Pricing & Commission"
        subtitle="Administrator pricing controls."
      >
        <section className="panel">
          <div className="panel-heading">
            <h2>
              Access denied
            </h2>

            <ShieldCheck
              size={20}
            />
          </div>

          <p className="muted">
            This area requires an Administrator account with PRICING_MANAGE permission.
          </p>
        </section>
      </StaffShell>
    );
  }

  return (
    <StaffShell
      title="Pricing & Commission"
      subtitle="Versioned pricing policy controls. Changes never rewrite historical booking or contract prices."
    >
      <div className="stack">
        {error && (
          <div
            className="panel"
            role="alert"
          >
            <div className="panel-heading">
              <strong>
                Action required
              </strong>

              <AlertCircle
                size={19}
              />
            </div>

            <p>
              {error}
            </p>
          </div>
        )}

        {success && (
          <div
            className="panel"
            role="status"
          >
            <div className="panel-heading">
              <strong>
                Saved
              </strong>

              <CheckCircle2
                size={19}
              />
            </div>

            <p>
              {success}
            </p>
          </div>
        )}

        <DataState
          loading={loading}
          error=""
        >
          {activePolicy
            ? (
              <ActivePolicyPanel
                policy={
                  activePolicy
                }
                onCreateDraft={
                  openDraftForm
                }
              />
            )
            : !loading
              ? (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      No active pricing policy
                    </h2>

                    <button
                      className="primary-button"
                      type="button"
                      onClick={
                        openDraftForm
                      }
                    >
                      <Plus
                        size={17}
                      />
                      {' '}
                      New pricing version
                    </button>
                  </div>

                  <p className="muted">
                    Caretake currently has no active pricing policy.
                  </p>
                </section>
              )
              : null}

          {formOpen && (
            <PricingForm
              form={form}
              formError={
                formError
              }
              submitting={
                submitting
              }
              onChange={
                updateField
              }
              onCancel={
                () =>
                  setFormOpen(
                    false,
                  )
              }
              onSubmit={
                createDraft
              }
            />
          )}

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>
                  Policy history
                </h2>

                <p className="muted">
                  Drafts can be reviewed before activation. Retired versions remain available for audit.
                </p>
              </div>

              <History
                size={20}
              />
            </div>

            {policies.length ===
            0
              ? (
                <p className="muted">
                  No pricing policies found.
                </p>
              )
              : (
                <div className="queue-list">
                  {policies.map(
                    policy => (
                      <PolicyRow
                        key={
                          policy.id
                        }
                        policy={
                          policy
                        }
                        activating={
                          activatingId ===
                          policy.id
                        }
                        onActivate={
                          () =>
                            activatePolicy(
                              policy,
                            )
                        }
                      />
                    ),
                  )}
                </div>
              )}
          </section>
        </DataState>
      </div>
    </StaffShell>
  );
}

function ActivePolicyPanel({
  policy,
  onCreateDraft,
}: {
  policy:
    PricingPolicy;

  onCreateDraft:
    () => void;
}) {
  const distanceRules =
    asDistanceRules(
      policy.transportPricingRules,
    );

  const contractRules =
    asContractRules(
      policy.contractPricingRules,
    );

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>
            Active policy v{policy.version}
          </h2>

          <p className="muted">
            Current rates and offerings used for new Caretake pricing snapshots.
          </p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={
            onCreateDraft
          }
        >
          <Plus
            size={17}
          />
          {' '}
          New pricing version
        </button>
      </div>

      <div className="pricing-summary-grid">
        <Metric
          label="Hourly care"
          value={
            `${policy.currency} ${policy.standardHourlyRate.toLocaleString()}`
          }
        />

        <Metric
          label="Minimum booking"
          value={
            `${policy.minimumBookingMinutes} min`
          }
        />

        <Metric
          label="3 days / week"
          value={
            contractRules
              .frequencies
              .THREE_DAYS_WEEK
              ? `${policy.currency} ${policy.threeDayWeeklyRate.toLocaleString()}`
              : 'Disabled'
          }
        />

        <Metric
          label="5 days / week"
          value={
            contractRules
              .frequencies
              .FIVE_DAYS_WEEK
              ? `${policy.currency} ${policy.fiveDayWeeklyRate.toLocaleString()}`
              : 'Disabled'
          }
        />

        <Metric
          label="Contract durations"
          value={
            contractDurationSummary(
              contractRules,
            )
          }
        />

        <Metric
          label="Contract minimum"
          value={
            `${policy.contractMinimumDailyMinutes} min/day`
          }
        />

        <Metric
          label="Commission"
          value={
            policy.commissionPercent ===
            null
              ? 'Not configured'
              : `${policy.commissionPercent}%`
          }
        />

        <Metric
          label="Settlement threshold"
          value={
            `${policy.currency} ${(policy.financeSettlementRules?.thresholdAmount ?? 50000).toLocaleString()}`
          }
        />

        <Metric
          label="Settlement timing"
          value={
            `${policy.financeSettlementRules?.settlementDeadlineDays ?? 7}d + ${policy.financeSettlementRules?.gracePeriodDays ?? 2}d grace`
          }
        />

        <Metric
          label="Overdue matching"
          value={
            policy.financeSettlementRules
              ?.restrictMatchingWhenOverdue ===
            false
              ? 'Allowed'
              : 'Restricted at threshold'
          }
        />

        <Metric
          label="Matching & transport"
          value={
            distanceRules
              ? `Distance allowance · max ${distanceRules.maxMatchingDistanceKm} km`
              : 'Legacy transport policy'
          }
        />

        <Metric
          label="Status"
          value={
            policy.status
          }
        />
      </div>

      <ContractOfferingSummary
        rules={
          contractRules
        }
        policy={
          policy
        }
      />

      {distanceRules && (
        <DistanceBandSummary
          rules={
            distanceRules
          }
          currency={
            policy.currency
          }
        />
      )}
    </section>
  );
}

function ContractOfferingSummary({
  rules,
  policy,
}: {
  rules:
    ContractPricingRules;

  policy:
    PricingPolicy;
}) {
  return (
    <div className="pricing-transport-summary">
      <div className="panel-heading">
        <div>
          <h3>
            Contract Offerings
          </h3>

          <p className="muted">
            These offerings are available for new Client contracts under this policy version.
          </p>
        </div>
      </div>

      <div className="pricing-band-grid">
        <OfferingCard
          label="1 month"
          enabled={
            rules
              .durations
              .ONE_MONTH
          }
        />

        <OfferingCard
          label="2 months"
          enabled={
            rules
              .durations
              .TWO_MONTHS
          }
        />

        <OfferingCard
          label="3 months"
          enabled={
            rules
              .durations
              .THREE_MONTHS
          }
        />

        <OfferingCard
          label="3 days / week"
          enabled={
            rules
              .frequencies
              .THREE_DAYS_WEEK
          }
          detail={
            `${policy.currency} ${policy.threeDayWeeklyRate.toLocaleString()} / week`
          }
        />

        <OfferingCard
          label="5 days / week"
          enabled={
            rules
              .frequencies
              .FIVE_DAYS_WEEK
          }
          detail={
            `${policy.currency} ${policy.fiveDayWeeklyRate.toLocaleString()} / week`
          }
        />
      </div>
    </div>
  );
}

function OfferingCard({
  label,
  enabled,
  detail,
}: {
  label:
    string;

  enabled:
    boolean;

  detail?:
    string;
}) {
  return (
    <div className="pricing-band-card">
      <strong>
        {label}
      </strong>

      <span>
        {enabled
          ? 'Enabled'
          : 'Disabled'}
      </span>

      {detail && (
        <span>
          {detail}
        </span>
      )}
    </div>
  );
}

function DistanceBandSummary({
  rules,
  currency,
}: {
  rules:
    DistanceAllowanceRules;

  currency:
    string;
}) {
  return (
    <div className="pricing-transport-summary">
      <div className="panel-heading">
        <div>
          <h3>
            Matching & Transport Allowance
          </h3>

          <p className="muted">
            Caretakers are matched by travel distance, not transport mode.
          </p>
        </div>
      </div>

      <div className="pricing-band-grid">
        {rules.bands.map(
          band => (
            <div
              className="pricing-band-card"
              key={
                band.maxDistanceKm
              }
            >
              <strong>
                {band.minDistanceKm ===
                0
                  ? '0–3'
                  : `>${band.minDistanceKm}–${band.maxDistanceKm}`}
                {' '}
                km
              </strong>

              <span>
                Client:{' '}
                {currency}{' '}
                {band.clientTransportAmount.toLocaleString()}
              </span>

              <span>
                CT allowance:{' '}
                {currency}{' '}
                {band.caretakerTransportAllowance.toLocaleString()}
              </span>

              {band.caretakeTransportSubsidy >
                0 && (
                <span>
                  Caretake subsidy:{' '}
                  {currency}{' '}
                  {band.caretakeTransportSubsidy.toLocaleString()}
                </span>
              )}
            </div>
          ),
        )}
      </div>

      <p className="muted pricing-policy-note">
        CT offer: {rules.caretakerOfferTimeoutSeconds}s · client search cycle: {Math.round(rules.clientSearchCycleSeconds / 60)} min · maximum eligible distance: {rules.maxMatchingDistanceKm} km.
      </p>
    </div>
  );
}

function PricingForm({
  form,
  formError,
  submitting,
  onChange,
  onCancel,
  onSubmit,
}: {
  form:
    DraftForm;

  formError:
    string;

  submitting:
    boolean;

  onChange:
    <
      K extends keyof DraftForm
    >(
      field:
        K,
      value:
        DraftForm[K],
    ) => void;

  onCancel:
    () => void;

  onSubmit:
    (
      event:
        FormEvent,
    ) => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>
            Create pricing draft
          </h2>

          <p className="muted">
            A draft has no effect on Clients or Caretakers until an Admin activates it.
          </p>
        </div>
      </div>

      <form
        className="stack"
        onSubmit={
          onSubmit
        }
      >
        <section className="pricing-section">
          <h3>
            Care pricing
          </h3>

          <div className="pricing-form-grid">
            <Field
              label="Currency"
              value={
                form.currency
              }
              onChange={
                value =>
                  onChange(
                    'currency',
                    value,
                  )
              }
            />

            <Field
              label="Hourly care rate"
              value={
                form.standardHourlyRate
              }
              onChange={
                value =>
                  onChange(
                    'standardHourlyRate',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Minimum booking (minutes)"
              value={
                form.minimumBookingMinutes
              }
              onChange={
                value =>
                  onChange(
                    'minimumBookingMinutes',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Commission (%)"
              value={
                form.commissionPercent
              }
              onChange={
                value =>
                  onChange(
                    'commissionPercent',
                    value,
                  )
              }
              type="number"
              step="0.01"
              optional
            />
          </div>
        </section>

        <section className="pricing-section">
          <h3>
            Caretaker commission settlement
          </h3>

          <p className="muted">
            These controls affect new matching eligibility only. An overdue Caretaker keeps access to Account, Earnings and Pay.
          </p>

          <div className="pricing-form-grid">
            <Field
              label="Restriction threshold (UGX)"
              value={
                form.settlementThresholdAmount
              }
              onChange={
                value =>
                  onChange(
                    'settlementThresholdAmount',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Settlement deadline (days)"
              value={
                form.settlementDeadlineDays
              }
              onChange={
                value =>
                  onChange(
                    'settlementDeadlineDays',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Grace period (days)"
              value={
                form.settlementGracePeriodDays
              }
              onChange={
                value =>
                  onChange(
                    'settlementGracePeriodDays',
                    value,
                  )
              }
              type="number"
            />
          </div>

          <label className="field">
            <span>
              <input
                type="checkbox"
                checked={
                  form.restrictMatchingWhenOverdue
                }
                onChange={
                  event =>
                    onChange(
                      'restrictMatchingWhenOverdue',
                      event.target.checked,
                    )
                }
              />
              {' '}
              Restrict new matching when overdue balance reaches the threshold after grace
            </span>
          </label>
        </section>

        <section className="pricing-section">
          <div className="panel-heading">
            <div>
              <h3>
                Contract pricing
              </h3>

              <p className="muted">
                Control which contract durations and weekly schedules Caretake offers for new contracts.
              </p>
            </div>
          </div>

          <div className="pricing-band-grid">
            <ToggleCard
              label="1 month"
              description="Allow new one-month contracts."
              checked={
                form.contractOneMonthEnabled
              }
              onChange={
                checked =>
                  onChange(
                    'contractOneMonthEnabled',
                    checked,
                  )
              }
            />

            <ToggleCard
              label="2 months"
              description="Allow new two-month contracts."
              checked={
                form.contractTwoMonthsEnabled
              }
              onChange={
                checked =>
                  onChange(
                    'contractTwoMonthsEnabled',
                    checked,
                  )
              }
            />

            <ToggleCard
              label="3 months"
              description="Allow new three-month contracts."
              checked={
                form.contractThreeMonthsEnabled
              }
              onChange={
                checked =>
                  onChange(
                    'contractThreeMonthsEnabled',
                    checked,
                  )
              }
            />

            <ToggleCard
              label="3 days / week"
              description="Allow contracts scheduled three days each week."
              checked={
                form.contractThreeDaysEnabled
              }
              onChange={
                checked =>
                  onChange(
                    'contractThreeDaysEnabled',
                    checked,
                  )
              }
            />

            <ToggleCard
              label="5 days / week"
              description="Allow contracts scheduled five days each week."
              checked={
                form.contractFiveDaysEnabled
              }
              onChange={
                checked =>
                  onChange(
                    'contractFiveDaysEnabled',
                    checked,
                  )
              }
            />
          </div>

          <div className="pricing-form-grid">
            <Field
              label="3-day weekly rate"
              value={
                form.threeDayWeeklyRate
              }
              onChange={
                value =>
                  onChange(
                    'threeDayWeeklyRate',
                    value,
                  )
              }
              type="number"
              helper={
                form.contractThreeDaysEnabled
                  ? 'Used for new 3-day/week contracts.'
                  : 'Stored for policy history; this offering is currently disabled.'
              }
            />

            <Field
              label="5-day weekly rate"
              value={
                form.fiveDayWeeklyRate
              }
              onChange={
                value =>
                  onChange(
                    'fiveDayWeeklyRate',
                    value,
                  )
              }
              type="number"
              helper={
                form.contractFiveDaysEnabled
                  ? 'Used for new 5-day/week contracts.'
                  : 'Stored for policy history; this offering is currently disabled.'
              }
            />

            <Field
              label="Contract minimum daily minutes"
              value={
                form.contractMinimumDailyMinutes
              }
              onChange={
                value =>
                  onChange(
                    'contractMinimumDailyMinutes',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Normal paid daily minutes"
              value={
                form.normalPaidDailyMinutes
              }
              onChange={
                value =>
                  onChange(
                    'normalPaidDailyMinutes',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Free daily threshold minutes"
              value={
                form.freeDailyThresholdMinutes
              }
              onChange={
                value =>
                  onChange(
                    'freeDailyThresholdMinutes',
                    value,
                  )
              }
              type="number"
            />

            <Field
              label="Overtime hourly rate"
              value={
                form.contractOvertimeHourlyRate
              }
              onChange={
                value =>
                  onChange(
                    'contractOvertimeHourlyRate',
                    value,
                  )
              }
              type="number"
              optional
            />
          </div>

          <p className="muted pricing-policy-note">
            At least one duration and one weekly schedule must remain enabled. Changes affect new contracts only; existing contract pricing snapshots remain unchanged.
          </p>
        </section>

        <section className="pricing-section">
          <div className="panel-heading">
            <div>
              <h3>
                Matching & Transport Allowance
              </h3>

              <p className="muted">
                One distance system controls Caretaker search eligibility and the transport allowance. Transport mode is not used for MVP1 matching.
              </p>
            </div>
          </div>

          <div className="pricing-band-grid">
            <div className="pricing-band-card pricing-band-fixed">
              <strong>
                0–3 km
              </strong>

              <span>
                Client pays: UGX 0
              </span>

              <span>
                CT receives: UGX 2,000
              </span>

              <span>
                Caretake subsidy: UGX 2,000
              </span>

              <small className="muted">
                Fixed MVP1 rule · once per completed job · subsidy is not commissionable.
              </small>
            </div>

            <DistanceBandInput
              label=">3–6 km"
              value={
                form.band3to6
              }
              onChange={
                value =>
                  onChange(
                    'band3to6',
                    value,
                  )
              }
            />

            <DistanceBandInput
              label=">6–10 km"
              value={
                form.band6to10
              }
              onChange={
                value =>
                  onChange(
                    'band6to10',
                    value,
                  )
              }
            />

            <DistanceBandInput
              label=">10–15 km"
              value={
                form.band10to15
              }
              onChange={
                value =>
                  onChange(
                    'band10to15',
                    value,
                  )
              }
            />
          </div>

          <div className="pricing-rule-strip">
            <span>
              <strong>
                Maximum matching distance
              </strong>
              {' '}
              15 km
            </span>

            <span>
              <strong>
                CT offer timeout
              </strong>
              {' '}
              60 sec
            </span>

            <span>
              <strong>
                Search cycle
              </strong>
              {' '}
              5 min
            </span>
          </div>

          <p className="muted pricing-policy-note">
            For bands above 3 km, the configured Client amount is also the Caretaker transport allowance. Caretake subsidy is UGX 0. If replacement matching would require a higher Client transport amount after confirmation, the Client must approve a new quote before the farther Caretaker is offered the job.
          </p>
        </section>

        <label className="field">
          <span>
            Notes
          </span>

          <textarea
            rows={4}
            maxLength={1000}
            value={
              form.notes
            }
            onChange={
              event =>
                onChange(
                  'notes',
                  event.target.value,
                )
            }
            placeholder="Why is this pricing version being created?"
          />
        </label>

        {formError && (
          <p
            className="muted"
            role="alert"
          >
            {formError}
          </p>
        )}

        <div className="action-row">
          <button
            type="button"
            className="secondary-button"
            disabled={
              submitting
            }
            onClick={
              onCancel
            }
          >
            Cancel
          </button>

          <button
            type="submit"
            className="primary-button"
            disabled={
              submitting ||
              Boolean(
                formError,
              )
            }
          >
            {submitting && (
              <Loader2
                size={16}
              />
            )}
            {' '}
            Create draft
          </button>
        </div>
      </form>
    </section>
  );
}

function ToggleCard({
  label,
  description,
  checked,
  onChange,
}: {
  label:
    string;

  description:
    string;

  checked:
    boolean;

  onChange:
    (
      checked:
        boolean,
    ) => void;
}) {
  return (
    <label className="pricing-band-card">
      <span>
        <input
          type="checkbox"
          checked={
            checked
          }
          onChange={
            event =>
              onChange(
                event.target.checked,
              )
          }
        />
        {' '}
        <strong>
          {label}
        </strong>
      </span>

      <small className="muted">
        {description}
      </small>
    </label>
  );
}

function DistanceBandInput({
  label,
  value,
  onChange,
}: {
  label:
    string;

  value:
    string;

  onChange:
    (
      value:
        string,
    ) => void;
}) {
  return (
    <div className="pricing-band-card">
      <strong>
        {label}
      </strong>

      <label className="field">
        <span>
          Client / CT amount (UGX)
        </span>

        <input
          type="number"
          min="0"
          step="1"
          value={
            value
          }
          onChange={
            event =>
              onChange(
                event.target.value,
              )
          }
        />
      </label>

      <small className="muted">
        Caretake subsidy: UGX 0
      </small>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  helper,
  optional = false,
  type = 'text',
  step,
}: {
  label:
    string;

  value:
    string;

  onChange:
    (
      value:
        string,
    ) => void;

  helper?:
    string;

  optional?:
    boolean;

  type?:
    'text' | 'number';

  step?:
    string;
}) {
  return (
    <label className="field">
      <span>
        {label}

        {optional && (
          <small>
            {' '}
            · Optional
          </small>
        )}
      </span>

      <input
        type={
          type
        }
        value={
          value
        }
        step={
          step
        }
        min={
          type ===
          'number'
            ? '0'
            : undefined
        }
        onChange={
          event =>
            onChange(
              event.target.value,
            )
        }
      />

      {helper && (
        <small className="muted">
          {helper}
        </small>
      )}
    </label>
  );
}

function PolicyRow({
  policy,
  activating,
  onActivate,
}: {
  policy:
    PricingPolicy;

  activating:
    boolean;

  onActivate:
    () => void;
}) {
  const distanceRules =
    asDistanceRules(
      policy.transportPricingRules,
    );

  const contractRules =
    asContractRules(
      policy.contractPricingRules,
    );

  return (
    <div className="queue-row">
      <div>
        <strong>
          Version {policy.version}
        </strong>

        <div className="muted">
          {formatDate(
            policy.createdAt,
          )}
        </div>
      </div>

      <StatusBadge value={policy.status} />

      <div>
        <strong>
          {policy.currency}{' '}
          {policy.standardHourlyRate.toLocaleString()}
          /hr
        </strong>

        <div className="muted">
          Commission:{' '}
          {policy.commissionPercent ===
          null
            ? 'Not configured'
            : `${policy.commissionPercent}%`}
        </div>

        <div className="muted">
          Contracts:{' '}
          {contractDurationSummary(
            contractRules,
          )}
        </div>

        <div className="muted">
          {distanceRules
            ? 'Distance allowance MVP1'
            : 'Legacy transport format'}
        </div>
      </div>

      {policy.status ===
        'DRAFT' && (
        <button
          type="button"
          className="primary-button"
          disabled={
            activating ||
            !distanceRules
          }
          onClick={
            onActivate
          }
          title={
            !distanceRules
              ? 'Create a new distance-allowance draft instead of activating this legacy transport draft.'
              : undefined
          }
        >
          {activating && (
            <Loader2
              size={16}
            />
          )}
          {' '}
          Review & Activate
        </button>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
}: {
  label:
    string;

  value:
    string;
}) {
  return (
    <div className="metric-card">
      <span className="muted">
        {label}
      </span>

      <strong>
        {value}
      </strong>
    </div>
  );
}

function contractDurationSummary(
  rules:
    ContractPricingRules,
) {
  const enabled: string[] =
    [];

  if (
    rules.durations.ONE_MONTH
  ) {
    enabled.push(
      '1 month',
    );
  }

  if (
    rules.durations.TWO_MONTHS
  ) {
    enabled.push(
      '2 months',
    );
  }

  if (
    rules.durations.THREE_MONTHS
  ) {
    enabled.push(
      '3 months',
    );
  }

  return enabled.join(
    ', ',
  );
}

function formatDate(
  value:
    string,
) {
  const date =
    new Date(
      value,
    );

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    'en-UG',
    {
      dateStyle:
        'medium',

      timeStyle:
        'short',
    },
  ).format(
    date,
  );
}