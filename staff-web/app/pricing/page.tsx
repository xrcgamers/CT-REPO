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
  apiFetch,
  postJson,
} from '@/lib/api';
import {
  getStaffSession,
} from '@/lib/auth';

type PricingPolicyStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'RETIRED';

type BodaPricingRules = {
  enabled: boolean;
  minimumFare: number | null;
  baseFare: number | null;
  perKm: number | null;
  perMinute: number | null;
};

type OwnTransportPricingRules = {
  enabled: boolean;
  minimumFare: number | null;
  perKm: number | null;
};

type PublicTaxiFareBand = {
  maxDistanceKm: number;
  fare: number;
};

type PublicTaxiPricingRules = {
  enabled: boolean;
  fareBands: PublicTaxiFareBand[];
};

type TransportPricingRules = {
  BODA: BodaPricingRules;
  OWN_TRANSPORT: OwnTransportPricingRules;
  PUBLIC_TAXI: PublicTaxiPricingRules;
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
    | number
    | null;

  commissionPercent:
    | string
    | number
    | null;

  effectiveFrom: string | null;
  effectiveUntil: string | null;

  notes: string | null;

  transportPricingRules:
    | TransportPricingRules
    | null;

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

  bodaEnabled: boolean;
  bodaMinimumFare: string;
  bodaBaseFare: string;
  bodaPerKm: string;
  bodaPerMinute: string;

  ownTransportEnabled: boolean;
  ownTransportMinimumFare: string;
  ownTransportPerKm: string;

  publicTaxiEnabled: boolean;
  publicTaxiFareBands: PublicTaxiFareBand[];

  notes: string;
};

const emptyForm: DraftForm = {
  currency: 'UGX',

  standardHourlyRate: '',
  minimumBookingMinutes: '',

  threeDayWeeklyRate: '',
  fiveDayWeeklyRate: '',

  contractMinimumDailyMinutes: '',
  normalPaidDailyMinutes: '',
  freeDailyThresholdMinutes: '',

  contractOvertimeHourlyRate: '',

  commissionPercent: '',

  bodaEnabled: false,
  bodaMinimumFare: '',
  bodaBaseFare: '',
  bodaPerKm: '',
  bodaPerMinute: '',

  ownTransportEnabled: false,
  ownTransportMinimumFare: '',
  ownTransportPerKm: '',

  publicTaxiEnabled: false,
  publicTaxiFareBands: [],

  notes: '',
};

export default function PricingPage() {
  const session = getStaffSession();

  const isAdmin =
  session?.user.role === 'ADMIN' ||
  session?.user.role === 'SUPER_ADMIN';

const canManage =
  session?.user.role === 'SUPER_ADMIN' ||
  (
    isAdmin &&
    (
      session?.user.permissions ?? []
    ).includes('PRICING_MANAGE')
  );

  const [
    policies,
    setPolicies,
  ] = useState<PricingPolicy[]>([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState('');

  const [
    form,
    setForm,
  ] = useState<DraftForm>(
    emptyForm,
  );

  const [
    formOpen,
    setFormOpen,
  ] = useState(false);

  const [
    submitting,
    setSubmitting,
  ] = useState(false);

  const [
    activatingId,
    setActivatingId,
  ] = useState<string | null>(
    null,
  );

  const [
    success,
    setSuccess,
  ] = useState('');

  const activePolicy =
    useMemo(
      () =>
        policies.find(
          (policy) =>
            policy.status ===
            'ACTIVE',
        ) ?? null,
      [policies],
    );

  const loadPolicies =
    useCallback(async () => {
      if (!canManage) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');

      try {
        const response =
          await apiFetch<
            ApiEnvelope<
              PricingPolicy[]
            >
          >('/staff/pricing');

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
        setLoading(false);
      }
    }, [canManage]);

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  function openDraftForm() {
    if (activePolicy) {
      setForm({
        currency:
          activePolicy.currency,

        standardHourlyRate:
          String(
            activePolicy.standardHourlyRate,
          ),

        minimumBookingMinutes:
          String(
            activePolicy.minimumBookingMinutes,
          ),

        threeDayWeeklyRate:
          String(
            activePolicy.threeDayWeeklyRate,
          ),

        fiveDayWeeklyRate:
          String(
            activePolicy.fiveDayWeeklyRate,
          ),

        contractMinimumDailyMinutes:
          String(
            activePolicy.contractMinimumDailyMinutes,
          ),

        normalPaidDailyMinutes:
          String(
            activePolicy.normalPaidDailyMinutes,
          ),

        freeDailyThresholdMinutes:
          String(
            activePolicy.freeDailyThresholdMinutes,
          ),

        contractOvertimeHourlyRate:
          activePolicy.contractOvertimeHourlyRate ===
          null
            ? ''
            : String(
                activePolicy.contractOvertimeHourlyRate,
              ),

        commissionPercent:
          activePolicy.commissionPercent ===
          null
            ? ''
            : String(
                activePolicy.commissionPercent,
              ),

        bodaEnabled:
          activePolicy.transportPricingRules?.BODA.enabled ??
          false,
        bodaMinimumFare:
          moneyToInput(
            activePolicy.transportPricingRules?.BODA.minimumFare,
          ),
        bodaBaseFare:
          moneyToInput(
            activePolicy.transportPricingRules?.BODA.baseFare,
          ),
        bodaPerKm:
          moneyToInput(
            activePolicy.transportPricingRules?.BODA.perKm,
          ),
        bodaPerMinute:
          moneyToInput(
            activePolicy.transportPricingRules?.BODA.perMinute,
          ),

        ownTransportEnabled:
          activePolicy.transportPricingRules?.OWN_TRANSPORT.enabled ??
          false,
        ownTransportMinimumFare:
          moneyToInput(
            activePolicy.transportPricingRules?.OWN_TRANSPORT.minimumFare,
          ),
        ownTransportPerKm:
          moneyToInput(
            activePolicy.transportPricingRules?.OWN_TRANSPORT.perKm,
          ),

        publicTaxiEnabled:
          activePolicy.transportPricingRules?.PUBLIC_TAXI.enabled ??
          false,
        publicTaxiFareBands:
          activePolicy.transportPricingRules?.PUBLIC_TAXI.fareBands?.map(
            (band) => ({ ...band }),
          ) ?? [],

        notes: '',
      });
    } else {
      setForm(emptyForm);
    }

    setError('');
    setSuccess('');
    setFormOpen(true);
  }

  function updateField<K extends keyof DraftForm>(
    field: K,
    value: DraftForm[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function positiveInteger(
    value: string,
  ) {
    const number =
      Number(value);

    return (
      Number.isInteger(number) &&
      number > 0
    );
  }

  const formError =
    useMemo(() => {
      if (
        form.currency.trim().length !==
        3
      ) {
        return 'Currency must be a 3-letter code.';
      }

      const requiredIntegerFields: Array<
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
        ] of requiredIntegerFields
      ) {
       if (
  !positiveInteger(
    String(form[field]),
  )
) {
          return `${label} must be a positive whole number.`;
        }
      }

      if (
        form.contractOvertimeHourlyRate &&
        !positiveInteger(
          form.contractOvertimeHourlyRate,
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

      const minimum =
        Number(
          form.contractMinimumDailyMinutes,
        );

      const normal =
        Number(
          form.normalPaidDailyMinutes,
        );

      const free =
        Number(
          form.freeDailyThresholdMinutes,
        );

      if (
        minimum > normal
      ) {
        return 'Contract minimum daily minutes cannot exceed normal paid daily minutes.';
      }

      if (
        normal > free
      ) {
        return 'Normal paid daily minutes cannot exceed the free daily threshold.';
      }

      if (form.bodaEnabled) {
        const fields = [
          ['Boda minimum fare', form.bodaMinimumFare],
          ['Boda base fare', form.bodaBaseFare],
          ['Boda per-km charge', form.bodaPerKm],
          ['Boda per-minute charge', form.bodaPerMinute],
        ] as const;

        for (const [label, value] of fields) {
          if (!nonNegativeInteger(value)) {
            return `${label} must be a non-negative whole UGX amount.`;
          }
        }
      }

      if (form.ownTransportEnabled) {
        const fields = [
          ['Own transport minimum allowance', form.ownTransportMinimumFare],
          ['Own transport per-km allowance', form.ownTransportPerKm],
        ] as const;

        for (const [label, value] of fields) {
          if (!nonNegativeInteger(value)) {
            return `${label} must be a non-negative whole UGX amount.`;
          }
        }
      }

      if (form.publicTaxiEnabled) {
        if (form.publicTaxiFareBands.length === 0) {
          return 'Add at least one public taxi fare band or disable Public Taxi pricing.';
        }

        let previousMaxDistanceKm = 0;

        for (const band of form.publicTaxiFareBands) {
          if (
            !Number.isFinite(band.maxDistanceKm) ||
            band.maxDistanceKm <= 0
          ) {
            return 'Every public taxi maximum distance must be greater than 0 km.';
          }

          if (
            band.maxDistanceKm <= previousMaxDistanceKm
          ) {
            return 'Public taxi fare bands must be ordered by increasing maximum distance.';
          }

          if (
            !Number.isInteger(band.fare) ||
            band.fare < 0
          ) {
            return 'Every public taxi fare must be a non-negative whole UGX amount.';
          }

          previousMaxDistanceKm =
            band.maxDistanceKm;
        }
      }

      return '';
    }, [form]);

  async function createDraft(
    event: FormEvent,
  ) {
    event.preventDefault();

    if (
      formError ||
      submitting
    ) {
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await postJson<
        ApiEnvelope<PricingPolicy>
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

          normalPaidDailyMinutes:
            Number(
              form.normalPaidDailyMinutes,
            ),

          freeDailyThresholdMinutes:
            Number(
              form.freeDailyThresholdMinutes,
            ),

          ...(form.contractOvertimeHourlyRate
            ? {
                contractOvertimeHourlyRate:
                  Number(
                    form.contractOvertimeHourlyRate,
                  ),
              }
            : {}),

          ...(form.commissionPercent
            ? {
                commissionPercent:
                  Number(
                    form.commissionPercent,
                  ),
              }
            : {}),

          transportPricingRules: {
            BODA: {
              enabled: form.bodaEnabled,
              minimumFare: nullableMoneyInput(form.bodaMinimumFare),
              baseFare: nullableMoneyInput(form.bodaBaseFare),
              perKm: nullableMoneyInput(form.bodaPerKm),
              perMinute: nullableMoneyInput(form.bodaPerMinute),
            },
            OWN_TRANSPORT: {
              enabled: form.ownTransportEnabled,
              minimumFare: nullableMoneyInput(form.ownTransportMinimumFare),
              perKm: nullableMoneyInput(form.ownTransportPerKm),
            },
            PUBLIC_TAXI: {
              enabled: form.publicTaxiEnabled,
              fareBands: form.publicTaxiFareBands.map((band) => ({
                maxDistanceKm: band.maxDistanceKm,
                fare: band.fare,
              })),
            },
          },

          ...(form.notes.trim()
            ? {
                notes:
                  form.notes.trim(),
              }
            : {}),
        },
      );

      setSuccess(
        'New pricing draft created. Review it before activation.',
      );

      setFormOpen(false);

      await loadPolicies();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create pricing draft',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function activatePolicy(
    policy: PricingPolicy,
  ) {
    if (
      activatingId ||
      policy.status !== 'DRAFT'
    ) {
      return;
    }

    const confirmed =
      window.confirm(
        `Activate pricing policy v${policy.version}?\n\nThis will retire the current active policy. Existing booking pricing snapshots will not change.`,
      );

    if (!confirmed) {
      return;
    }

    setActivatingId(
      policy.id,
    );

    setError('');
    setSuccess('');

    try {
      await postJson<
        ApiEnvelope<PricingPolicy>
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
            <h2>Access denied</h2>
            <ShieldCheck
              size={20}
            />
          </div>

          <p className="muted">
            This area requires an
            Administrator account with
            PRICING_MANAGE permission.
          </p>
        </section>
      </StaffShell>
    );
  }

  return (
    <StaffShell
      title="Pricing & Commission"
      subtitle="Versioned pricing policy controls. Changes never rewrite historical booking prices."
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

            <p>{error}</p>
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

            <p>{success}</p>
          </div>
        )}

        <DataState
          loading={loading}
          error=""
        >
          {activePolicy && (
            <ActivePolicyPanel
              policy={
                activePolicy
              }
              onCreateDraft={
                openDraftForm
              }
            />
          )}

          {!activePolicy &&
            !loading && (
              <section className="panel">
                <div className="panel-heading">
                  <h2>
                    No active pricing policy
                  </h2>
                </div>

                <p className="muted">
                  Caretake currently has
                  no active pricing
                  policy.
                </p>
              </section>
            )}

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
              onCancel={() =>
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
                  Drafts can be reviewed
                  before activation.
                  Retired versions remain
                  available for audit.
                </p>
              </div>

              <History
                size={20}
              />
            </div>

            {policies.length ===
            0 ? (
              <p className="muted">
                No pricing policies
                found.
              </p>
            ) : (
              <div className="queue-list">
                {policies.map(
                  (policy) => (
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
                      onActivate={() =>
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
  policy: PricingPolicy;
  onCreateDraft: () => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>
            Active policy v
            {policy.version}
          </h2>

          <p className="muted">
            Current rates used for new
            Caretake pricing snapshots.
          </p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={
            onCreateDraft
          }
        >
          <Plus size={17} />
          New pricing version
        </button>
      </div>

      <div className="pricing-summary-grid">
        <Metric
          label="Hourly care"
          value={`${policy.currency} ${policy.standardHourlyRate.toLocaleString()}`}
        />

        <Metric
          label="Minimum booking"
          value={`${policy.minimumBookingMinutes} min`}
        />

        <Metric
          label="3 days / week"
          value={`${policy.currency} ${policy.threeDayWeeklyRate.toLocaleString()}`}
        />

        <Metric
          label="5 days / week"
          value={`${policy.currency} ${policy.fiveDayWeeklyRate.toLocaleString()}`}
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
          label="Transport"
          value={transportSummary(policy.transportPricingRules)}
        />

        <Metric
          label="Status"
          value={
            policy.status
          }
        />
      </div>
    </section>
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
  form: DraftForm;
  formError: string;
  submitting: boolean;
  onChange: <K extends keyof DraftForm>(
    field: K,
    value: DraftForm[K],
  ) => void;
  onCancel: () => void;
  onSubmit: (
    event: FormEvent,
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
            A draft has no effect on
            customers until an Admin
            activates it.
          </p>
        </div>
      </div>

      <form
        className="stack"
        onSubmit={onSubmit}
      >
        <div className="pricing-form-grid">
          <Field
            label="Currency"
            value={
              form.currency
            }
            onChange={(value) =>
              onChange(
                'currency',
                value,
              )
            }
            helper="ISO currency code. Caretake currently uses UGX."
          />

          <Field
            label="Hourly rate"
            value={
              form.standardHourlyRate
            }
            onChange={(value) =>
              onChange(
                'standardHourlyRate',
                value,
              )
            }
            type="number"
            helper="Base individual booking price per hour."
          />

          <Field
            label="Minimum booking (minutes)"
            value={
              form.minimumBookingMinutes
            }
            onChange={(value) =>
              onChange(
                'minimumBookingMinutes',
                value,
              )
            }
            type="number"
          />

          <Field
            label="3-day weekly contract"
            value={
              form.threeDayWeeklyRate
            }
            onChange={(value) =>
              onChange(
                'threeDayWeeklyRate',
                value,
              )
            }
            type="number"
          />

          <Field
            label="5-day weekly contract"
            value={
              form.fiveDayWeeklyRate
            }
            onChange={(value) =>
              onChange(
                'fiveDayWeeklyRate',
                value,
              )
            }
            type="number"
          />

          <Field
            label="Contract minimum daily minutes"
            value={
              form.contractMinimumDailyMinutes
            }
            onChange={(value) =>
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
            onChange={(value) =>
              onChange(
                'normalPaidDailyMinutes',
                value,
              )
            }
            type="number"
            helper="Current rule baseline: first 8 hours = 480 minutes."
          />

          <Field
            label="Free daily threshold"
            value={
              form.freeDailyThresholdMinutes
            }
            onChange={(value) =>
              onChange(
                'freeDailyThresholdMinutes',
                value,
              )
            }
            type="number"
            helper="Current contract rule baseline: through hour 9 = 540 minutes."
          />

          <Field
            label="Overtime hourly rate"
            value={
              form.contractOvertimeHourlyRate
            }
            onChange={(value) =>
              onChange(
                'contractOvertimeHourlyRate',
                value,
              )
            }
            type="number"
            optional
            helper="Leave empty until the overtime policy is approved."
          />

          <Field
            label="Caretake commission (%)"
            value={
              form.commissionPercent
            }
            onChange={(value) =>
              onChange(
                'commissionPercent',
                value,
              )
            }
            type="number"
            optional
            step="0.01"
            helper="Leave empty until the commission percentage is approved."
          />
        </div>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Transport pricing</h3>
              <p className="muted">
                Configure only approved Caretake transport rates.
                Disabled modes are not priceable.
              </p>
            </div>
          </div>

          <div className="pricing-form-grid">
            <TransportToggle
              label="Boda"
              checked={form.bodaEnabled}
              onChange={(checked) =>
                onChange('bodaEnabled', checked)
              }
            />

            <TransportToggle
              label="Own transport"
              checked={form.ownTransportEnabled}
              onChange={(checked) =>
                onChange('ownTransportEnabled', checked)
              }
            />

            <TransportToggle
              label="Public taxi"
              checked={form.publicTaxiEnabled}
              onChange={(checked) =>
                onChange('publicTaxiEnabled', checked)
              }
            />
          </div>

          {form.bodaEnabled && (
            <div className="pricing-form-grid">
              <Field label="Boda minimum fare" value={form.bodaMinimumFare}
                onChange={(v) => onChange('bodaMinimumFare', v)} type="number" />
              <Field label="Boda base fare" value={form.bodaBaseFare}
                onChange={(v) => onChange('bodaBaseFare', v)} type="number" />
              <Field label="Boda per km" value={form.bodaPerKm}
                onChange={(v) => onChange('bodaPerKm', v)} type="number" />
              <Field label="Boda per minute" value={form.bodaPerMinute}
                onChange={(v) => onChange('bodaPerMinute', v)} type="number" />
            </div>
          )}

          {form.ownTransportEnabled && (
            <div className="pricing-form-grid">
              <Field label="Own transport minimum allowance"
                value={form.ownTransportMinimumFare}
                onChange={(v) => onChange('ownTransportMinimumFare', v)}
                type="number" />
              <Field label="Own transport per km"
                value={form.ownTransportPerKm}
                onChange={(v) => onChange('ownTransportPerKm', v)}
                type="number" />
            </div>
          )}

          {form.publicTaxiEnabled && (
            <PublicTaxiFareBandsEditor
              fareBands={form.publicTaxiFareBands}
              onChange={(fareBands) =>
                onChange('publicTaxiFareBands', fareBands)
              }
            />
          )}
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
            onChange={(event) =>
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

            Create draft
          </button>
        </div>
      </form>
    </section>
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
  label: string;
  value: string;
  onChange: (
    value: string,
  ) => void;
  helper?: string;
  optional?: boolean;
  type?: 'text' | 'number';
  step?: string;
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
        type={type}
        value={value}
        step={step}
        min={
          type === 'number'
            ? '0'
            : undefined
        }
        onChange={(event) =>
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
  policy: PricingPolicy;
  activating: boolean;
  onActivate: () => void;
}) {
  return (
    <div className="queue-row">
      <div>
        <strong>
          Version{' '}
          {policy.version}
        </strong>

        <div className="muted">
          {formatDate(
            policy.createdAt,
          )}
        </div>
      </div>

      <StatusBadge
        value={policy.status}
      />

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
      </div>

      {policy.status ===
        'DRAFT' && (
        <button
          type="button"
          className="primary-button"
          disabled={
            activating
          }
          onClick={
            onActivate
          }
        >
          {activating && (
            <Loader2
              size={16}
            />
          )}

          Activate
        </button>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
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

function TransportToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <small className="muted">
        Enable only when approved pricing is configured.
      </small>
    </label>
  );
}

function PublicTaxiFareBandsEditor({
  fareBands,
  onChange,
}: {
  fareBands: PublicTaxiFareBand[];
  onChange: (fareBands: PublicTaxiFareBand[]) => void;
}) {
  function updateBand(
    index: number,
    field: keyof PublicTaxiFareBand,
    value: string,
  ) {
    onChange(
      fareBands.map((band, bandIndex) => {
        if (bandIndex !== index) return band;

        return {
          ...band,
          [field]:
            value === ''
              ? -1
              : Number(value),
        };
      }),
    );
  }

  return (
    <div className="stack">
      <div className="panel-heading">
        <div>
          <h3>Public taxi fare bands</h3>
          <p className="muted">
            Price each boarded public-taxi leg by its road distance.
            Bands are inclusive upper bounds and must be ordered from
            shortest to longest. Journeys beyond the largest band are
            not extrapolated.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() =>
            onChange([
              ...fareBands,
              {
                maxDistanceKm: -1,
                fare: -1,
              },
            ])
          }
        >
          <Plus size={16} />
          Add fare band
        </button>
      </div>

      {fareBands.map((band, index) => (
        <div className="pricing-form-grid" key={index}>
          <Field
            label="Up to distance (km)"
            value={
              band.maxDistanceKm < 0
                ? ''
                : String(band.maxDistanceKm)
            }
            onChange={(value) =>
              updateBand(index, 'maxDistanceKm', value)
            }
            type="number"
            step="0.1"
            helper="Inclusive upper bound for one boarded taxi leg."
          />

          <Field
            label="Fare (UGX)"
            value={
              band.fare < 0
                ? ''
                : String(band.fare)
            }
            onChange={(value) =>
              updateBand(index, 'fare', value)
            }
            type="number"
          />

          <div className="field">
            <span>Action</span>
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                onChange(
                  fareBands.filter(
                    (_, bandIndex) =>
                      bandIndex !== index,
                  ),
                )
              }
            >
              Remove
            </button>
          </div>
        </div>
      ))}

      {fareBands.length === 0 && (
        <p className="muted">
          No public taxi fare bands configured.
        </p>
      )}
    </div>
  );
}

function moneyToInput(
  value: number | null | undefined,
) {
  return value === null || value === undefined
    ? ''
    : String(value);
}

function nullableMoneyInput(value: string) {
  return value.trim() === ''
    ? null
    : Number(value);
}

function nonNegativeInteger(value: string) {
  if (value.trim() === '') return false;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0;
}

function transportSummary(
  rules: TransportPricingRules | null,
) {
  if (!rules) return 'Not configured';

  const enabled = [
    rules.BODA.enabled ? 'Boda' : null,
    rules.OWN_TRANSPORT.enabled ? 'Own' : null,
    rules.PUBLIC_TAXI.enabled ? 'Taxi' : null,
  ].filter(Boolean);

  return enabled.length > 0
    ? enabled.join(', ')
    : 'Disabled';
}

function formatDate(
  value: string,
) {
  const date =
    new Date(value);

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
      dateStyle: 'medium',
      timeStyle: 'short',
    },
  ).format(date);
}