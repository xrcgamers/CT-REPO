// CARETAKE_PRICING_REACTIVATION_V1
// CARETAKE_PRICING_BACKBONE_V2_1
"use client";


import './pricing-workspace.css';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

import { StaffShell } from '@/components/staff-shell';
import {
  deleteJson,
  getJson,
  patchJson,
  postJson,
} from '@/lib/api';

type ServiceType =
  | 'BABY_CARE'
  | 'ELDERLY_CARE'
  | 'SPECIAL_NEEDS_CARE'
  | 'HOME_CARE';


type TransportPricingRules = {
  BODA: {
    enabled: boolean;
    minimumFare: number | null;
    baseFare: number | null;
    perKm: number | null;
    perMinute: number | null;
  };
  OWN_TRANSPORT: {
    enabled: boolean;
    minimumFare: number | null;
    perKm: number | null;
  };
  PUBLIC_TAXI: {
    enabled: boolean;
    fareBands: {
      maxDistanceKm: number;
      fare: number;
    }[];
  };
};

type FinanceSettlementRules = {
  thresholdAmount: number;
  settlementDeadlineDays: number;
  gracePeriodDays: number;
  restrictMatchingWhenOverdue: boolean;
};

type Policy = {
  id: string;
  version: number;
  status: 'DRAFT' | 'ACTIVE' | 'RETIRED';

  currency: string;
  standardHourlyRate: number;
  minimumBookingMinutes: number;
  threeDayWeeklyRate: number;
  fiveDayWeeklyRate: number;
  contractMinimumDailyMinutes: number;
  normalPaidDailyMinutes: number;
  freeDailyThresholdMinutes: number;
  contractOvertimeHourlyRate?: number | null;
  commissionPercent?: string | number | null;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  notes?: string | null;
  transportPricingRules?: TransportPricingRules | null;
  financeSettlementRules?: FinanceSettlementRules | null;

  name?: string | null;
  maximumCombinedDiscountPercent?: number | null;
};

type ServicePolicy = {
  id: string;
  serviceType: ServiceType;
  minimumDurationMinutes?: number | null;
  durationIncrementMinutes?: number | null;
  minimumActivities?: number | null;
  maximumActivities?: number | null;
  maximumChargeableActivities?: number | null;
  additionalRecipientMode?: 'NONE' | 'FIXED' | 'PERCENT';
  additionalRecipientValue?: number | null;
  active: boolean;
};

type FactorOption = {
  id?: string;
  code: string;
  label: string;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  priceAdjustment?: number | null;
  estimatedMinutes?: number | null;
  active?: boolean;
};

type Factor = {
  id: string;
  serviceType: ServiceType;
  code: string;
  serviceItemCode?: string | null;
  displayName: string;
  description?: string | null;
  factorType:
    | 'ACTIVITY'
    | 'TASK'
    | 'RECIPIENT'
    | 'SUPPORT'
    | 'SCHEDULE'
    | 'SUPPLY'
    | 'ADDON';
  pricingMethod:
    | 'INCLUDED'
    | 'FIXED'
    | 'PER_UNIT'
    | 'PER_RECIPIENT'
    | 'PER_HOUR'
    | 'PER_OCCURRENCE'
    | 'PERCENT';
  amount?: number | null;
  estimatedMinutes?: number | null;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  active: boolean;
  sortOrder: number;
  options: FactorOption[];
};

type ContractDuration = {
  code: string;
  label: string;
  months: number;
  discountType?: 'PERCENT' | 'FIXED' | null;
  discountValue?: number | null;
  active: boolean;
};

type Discount = {
  id: string;
  name: string;
  description?: string | null;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  startsAt?: string | null;
  endsAt?: string | null;
  serviceTypes?: ServiceType[] | null;
  weekdays?: number[] | null;
  contractDurationCodes?: string[] | null;
  pricingFactorCodes?: string[] | null;
  minimumActivities?: number | null;
  appliesToActivitySubtotal?: boolean;
  firstBookingOnly: boolean;
  stackable: boolean;
  priority: number;
  active: boolean;
};

type Workspace = {
  policy: Policy;
  servicePolicies: ServicePolicy[];
  factors: Factor[];
  contractDurations: ContractDuration[];
  discounts: Discount[];
};

const SERVICE_LABELS: Record<ServiceType, string> = {
  BABY_CARE: 'Baby Care',
  ELDERLY_CARE: 'Elderly Care',
  SPECIAL_NEEDS_CARE: 'Special Needs Care',
  HOME_CARE: 'Home Care',
};

const SERVICES = Object.keys(
  SERVICE_LABELS,
) as ServiceType[];

const WEEKDAYS = [
  ['1', 'Mon'],
  ['2', 'Tue'],
  ['3', 'Wed'],
  ['4', 'Thu'],
  ['5', 'Fri'],
  ['6', 'Sat'],
  ['0', 'Sun'],
] as const;

function numberOrNull(value: string) {
  return value.trim() === ''
    ? null
    : Number(value);
}

function csv(value: FormDataEntryValue | null) {
  return String(value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeWorkspace(
  workspace: Workspace,
): Workspace {
  const transport =
    workspace.policy.transportPricingRules ??
    ({} as TransportPricingRules);

  const finance =
    workspace.policy.financeSettlementRules ??
    ({} as FinanceSettlementRules);

  return {
    ...workspace,
    policy: {
      ...workspace.policy,
      transportPricingRules: {
        BODA: {
          enabled:
            transport.BODA?.enabled ?? false,
          minimumFare:
            transport.BODA?.minimumFare ?? null,
          baseFare:
            transport.BODA?.baseFare ?? null,
          perKm:
            transport.BODA?.perKm ?? null,
          perMinute:
            transport.BODA?.perMinute ?? null,
        },
        OWN_TRANSPORT: {
          enabled:
            transport.OWN_TRANSPORT?.enabled ??
            false,
          minimumFare:
            transport.OWN_TRANSPORT?.minimumFare ??
            null,
          perKm:
            transport.OWN_TRANSPORT?.perKm ?? null,
        },
        PUBLIC_TAXI: {
          enabled:
            transport.PUBLIC_TAXI?.enabled ??
            false,
          fareBands:
            transport.PUBLIC_TAXI?.fareBands ?? [],
        },
      },
      financeSettlementRules: {
        thresholdAmount:
          finance.thresholdAmount ?? 0,
        settlementDeadlineDays:
          finance.settlementDeadlineDays ?? 1,
        gracePeriodDays:
          finance.gracePeriodDays ?? 0,
        restrictMatchingWhenOverdue:
          finance.restrictMatchingWhenOverdue ??
          false,
      },
    },
  };
}

function localDate(value?: string | null) {
  return value ? value.slice(0, 10) : '';
}

export default function PricingWorkspacePage() {
  const [policies, setPolicies] =
    useState<Policy[]>([]);
  const [policyId, setPolicyId] =
    useState('');
  const [workspace, setWorkspace] =
    useState<Workspace | null>(null);
  const [loading, setLoading] =
    useState(true);
  const [busy, setBusy] =
    useState('');
  const [error, setError] =
    useState('');
  const [success, setSuccess] =
    useState('');
  const [editingFactorId, setEditingFactorId] =
    useState<string | null>(null);
  const [editingDiscountId, setEditingDiscountId] =
    useState<string | null>(null);

  async function loadPolicies() {
    const response =
      await getJson<{
        success: true;
        data: Policy[];
      }>('/staff/pricing');

    const rows = response.data ?? [];
    setPolicies(rows);

    const draft =
      rows.find(
        (row: Policy) => row.status === 'DRAFT',
      );

    const selected =
      draft ??
      rows.find(
        (row: Policy) => row.status === 'ACTIVE',
      ) ??
      rows[0];

    if (selected && !policyId) {
      setPolicyId(selected.id);
    }
  }

  async function loadWorkspace(id: string) {
    if (!id) return;

    setLoading(true);
    setError('');

    try {
      const response =
        await getJson<{
          success: true;
          data: Workspace;
        }>(
          `/staff/pricing/${id}/workspace`,
        );

      setWorkspace(normalizeWorkspace(response.data));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to load pricing workspace',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPolicies().catch((e) => {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to load pricing policies',
      );
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (policyId) {
      void loadWorkspace(policyId);
    }
  }, [policyId]);

  const readOnly =
    workspace?.policy.status !== 'DRAFT';

  const byService = useMemo(
    () =>
      new Map(
        workspace?.servicePolicies.map(
          (row) => [
            row.serviceType,
            row,
          ],
        ),
      ),
    [workspace],
  );

  const factorsByService = useMemo(() => {
    const map = new Map<
      ServiceType,
      Factor[]
    >();

    for (const type of SERVICES) {
      map.set(type, []);
    }

    for (const factor of
      workspace?.factors ?? []) {
      map.get(factor.serviceType)?.push(
        factor,
      );
    }

    return map;
  }, [workspace]);

  function notify(message: string) {
    setError('');
    setSuccess(message);
  }

  async function refresh() {
    if (workspace) {
      await loadWorkspace(
        workspace.policy.id,
      );
    }
  }

  async function saveService(
    serviceType: ServiceType,
    form: HTMLFormElement,
  ) {
    if (!workspace || readOnly || busy)
      return;

    const fd = new FormData(form);
    setBusy(`service-${serviceType}`);
    setError('');
    setSuccess('');

    try {
      await patchJson(
        `/staff/pricing/${workspace.policy.id}/workspace/services/${serviceType}`,
        {
          minimumDurationMinutes:
            numberOrNull(
              String(
                fd.get(
                  'minimumDurationMinutes',
                ) ?? '',
              ),
            ),
          durationIncrementMinutes:
            numberOrNull(
              String(
                fd.get(
                  'durationIncrementMinutes',
                ) ?? '',
              ),
            ),
          minimumActivities:
            numberOrNull(
              String(
                fd.get(
                  'minimumActivities',
                ) ?? '',
              ),
            ),
          maximumActivities:
            numberOrNull(
              String(
                fd.get(
                  'maximumActivities',
                ) ?? '',
              ),
            ),
          maximumChargeableActivities:
            numberOrNull(
              String(
                fd.get(
                  'maximumChargeableActivities',
                ) ?? '',
              ),
            ),
          additionalRecipientMode:
            String(
              fd.get(
                'additionalRecipientMode',
              ) ?? 'NONE',
            ),
          additionalRecipientValue:
            numberOrNull(
              String(
                fd.get(
                  'additionalRecipientValue',
                ) ?? '',
              ),
            ),
          active: true,
        },
      );

      notify(
        `${SERVICE_LABELS[serviceType]} rules saved.`,
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save service pricing rules',
      );
    } finally {
      setBusy('');
    }
  }


  async function saveProductionControls(
    form: HTMLFormElement,
  ) {
    if (!workspace || readOnly || busy) return;

    const fd = new FormData(form);
    const n = (name: string) =>
      numberOrNull(
        String(fd.get(name) ?? ''),
      );

    const fareBands = String(
      fd.get('publicTaxiFareBands') ?? '',
    )
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [distance, fare] =
          line
            .split('|')
            .map((value) =>
              value.trim(),
            );

        return {
          maxDistanceKm:
            Number(distance),
          fare: Number(fare),
        };
      });

    setBusy('production-controls');
    setError('');
    setSuccess('');

    try {
      await patchJson(
        `/staff/pricing/${workspace.policy.id}/workspace/production-controls`,
        {
          currency:
            String(
              fd.get('currency') ??
                'UGX',
            ).trim(),
          standardHourlyRate:
            n('standardHourlyRate'),
          minimumBookingMinutes:
            n('minimumBookingMinutes'),
          threeDayWeeklyRate:
            n('threeDayWeeklyRate'),
          fiveDayWeeklyRate:
            n('fiveDayWeeklyRate'),
          contractMinimumDailyMinutes:
            n(
              'contractMinimumDailyMinutes',
            ),
          normalPaidDailyMinutes:
            n(
              'normalPaidDailyMinutes',
            ),
          freeDailyThresholdMinutes:
            n(
              'freeDailyThresholdMinutes',
            ),
          contractOvertimeHourlyRate:
            n(
              'contractOvertimeHourlyRate',
            ),
          commissionPercent:
            n('commissionPercent'),
          effectiveFrom:
            String(
              fd.get('effectiveFrom') ??
                '',
            ) || null,
          effectiveUntil:
            String(
              fd.get('effectiveUntil') ??
                '',
            ) || null,
          notes:
            String(
              fd.get('notes') ?? '',
            ) || null,

          transportPricingRules: {
            BODA: {
              enabled:
                fd.get('bodaEnabled') ===
                'on',
              minimumFare:
                n('bodaMinimumFare'),
              baseFare:
                n('bodaBaseFare'),
              perKm:
                n('bodaPerKm'),
              perMinute:
                n('bodaPerMinute'),
            },
            OWN_TRANSPORT: {
              enabled:
                fd.get(
                  'ownTransportEnabled',
                ) === 'on',
              minimumFare:
                n(
                  'ownTransportMinimumFare',
                ),
              perKm:
                n('ownTransportPerKm'),
            },
            PUBLIC_TAXI: {
              enabled:
                fd.get(
                  'publicTaxiEnabled',
                ) === 'on',
              fareBands,
            },
          },

          financeSettlementRules: {
            thresholdAmount:
              n(
                'settlementThresholdAmount',
              ) ?? 0,
            settlementDeadlineDays:
              n(
                'settlementDeadlineDays',
              ) ?? 1,
            gracePeriodDays:
              n(
                'gracePeriodDays',
              ) ?? 0,
            restrictMatchingWhenOverdue:
              fd.get(
                'restrictMatchingWhenOverdue',
              ) === 'on',
          },
        },
      );

      notify(
        'Production pricing controls saved.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save production pricing controls',
      );
    } finally {
      setBusy('');
    }
  }

  async function savePolicySettings(
    form: HTMLFormElement,
  ) {
    if (!workspace || readOnly || busy)
      return;

    const fd = new FormData(form);
    setBusy('settings');

    try {
      await patchJson(
        `/staff/pricing/${workspace.policy.id}/workspace/settings`,
        {
          name:
            String(
              fd.get('name') ?? '',
            ).trim() || null,
          maximumCombinedDiscountPercent:
            numberOrNull(
              String(
                fd.get(
                  'maximumCombinedDiscountPercent',
                ) ?? '',
              ),
            ),
        },
      );

      notify(
        'Pricing policy settings saved.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save policy settings',
      );
    } finally {
      setBusy('');
    }
  }

  async function saveFactor(
    form: HTMLFormElement,
    factor?: Factor,
  ) {
    if (!workspace || readOnly || busy)
      return;

    const fd = new FormData(form);
    const options = csv(
      fd.get('bands'),
    ).map((raw, index) => {
      const parts = raw
        .split('|')
        .map((part) => part.trim());

      return {
        code:
          parts[0] ||
          `BAND_${index + 1}`,
        label:
          parts[1] ||
          parts[0] ||
          `Band ${index + 1}`,
        minimumQuantity:
          parts[2]
            ? Number(parts[2])
            : null,
        maximumQuantity:
          parts[3]
            ? Number(parts[3])
            : null,
        priceAdjustment:
          parts[4]
            ? Number(parts[4])
            : null,
        estimatedMinutes:
          parts[5]
            ? Number(parts[5])
            : null,
        active: true,
        sortOrder: index,
      };
    });

    const body = {
      serviceType: String(
        fd.get('serviceType'),
      ),
      code: String(
        fd.get('code') ?? '',
      ),
      serviceItemCode:
        String(
          fd.get('serviceItemCode') ?? '',
        ).trim() || null,
      displayName: String(
        fd.get('displayName') ?? '',
      ),
      description:
        String(
          fd.get('description') ?? '',
        ).trim() || null,
      factorType: String(
        fd.get('factorType'),
      ),
      pricingMethod: String(
        fd.get('pricingMethod'),
      ),
      amount: numberOrNull(
        String(fd.get('amount') ?? ''),
      ),
      estimatedMinutes:
        numberOrNull(
          String(
            fd.get(
              'estimatedMinutes',
            ) ?? '',
          ),
        ),
      minimumQuantity:
        numberOrNull(
          String(
            fd.get(
              'minimumQuantity',
            ) ?? '',
          ),
        ),
      maximumQuantity:
        numberOrNull(
          String(
            fd.get(
              'maximumQuantity',
            ) ?? '',
          ),
        ),
      active:
        fd.get('active') === 'on',
      sortOrder:
        numberOrNull(
          String(
            fd.get('sortOrder') ?? '',
          ),
        ) ?? 0,
      options,
    };

    setBusy(
      factor
        ? `factor-${factor.id}`
        : 'factor-new',
    );

    try {
      if (factor) {
        await patchJson(
          `/staff/pricing/${workspace.policy.id}/workspace/factors/${factor.id}`,
          body,
        );
        notify(
          `${body.displayName} updated.`,
        );
      } else {
        await postJson(
          `/staff/pricing/${workspace.policy.id}/workspace/factors`,
          body,
        );
        form.reset();
        notify(
          `${body.displayName} added.`,
        );
      }

      setEditingFactorId(null);
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save pricing item',
      );
    } finally {
      setBusy('');
    }
  }

  async function removeFactor(
    factor: Factor,
  ) {
    if (!workspace || readOnly || busy)
      return;

    setBusy(`factor-${factor.id}`);

    try {
      await deleteJson(
        `/staff/pricing/${workspace.policy.id}/workspace/factors/${factor.id}`,
      );
      notify(
        `${factor.displayName} removed from this draft.`,
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to remove pricing item',
      );
    } finally {
      setBusy('');
    }
  }

  async function saveDurations(
    form: HTMLFormElement,
  ) {
    if (!workspace || readOnly || busy)
      return;

    const fd = new FormData(form);

    const rows =
      workspace.contractDurations.map(
        (row, index) => ({
          code: row.code,
          label: String(
            fd.get(
              `duration-label-${index}`,
            ) ?? row.label,
          ),
          months:
            Number(
              fd.get(
                `duration-months-${index}`,
              ) ?? row.months,
            ) || row.months,
          discountType:
            String(
              fd.get(
                `duration-type-${index}`,
              ) ?? '',
            ) || null,
          discountValue:
            numberOrNull(
              String(
                fd.get(
                  `duration-value-${index}`,
                ) ?? '',
              ),
            ),
          active:
            fd.get(
              `duration-active-${index}`,
            ) === 'on',
          sortOrder: index,
        }),
      );

    setBusy('durations');

    try {
      await patchJson(
        `/staff/pricing/${workspace.policy.id}/workspace/contract-durations`,
        { rows },
      );
      notify(
        'Recurring care durations saved.',
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save recurring durations',
      );
    } finally {
      setBusy('');
    }
  }

  async function saveDiscount(
    form: HTMLFormElement,
    discount?: Discount,
  ) {
    if (!workspace || readOnly || busy)
      return;

    const fd = new FormData(form);

    const selectedWeekdays =
      WEEKDAYS.filter(
        ([value]) =>
          fd.get(
            `weekday-${value}`,
          ) === 'on',
      ).map(([value]) =>
        Number(value),
      );

    const selectedServices =
      SERVICES.filter(
        (service) =>
          fd.get(
            `service-${service}`,
          ) === 'on',
      );

    const body = {
      name: String(
        fd.get('name') ?? '',
      ),
      description:
        String(
          fd.get('description') ?? '',
        ).trim() || null,
      discountType: String(
        fd.get('discountType') ??
          'PERCENT',
      ),
      value: Number(
        fd.get('value') ?? 0,
      ),
      startsAt:
        String(
          fd.get('startsAt') ?? '',
        ) || null,
      endsAt:
        String(
          fd.get('endsAt') ?? '',
        ) || null,
      serviceTypes:
        selectedServices.length
          ? selectedServices
          : null,
      weekdays:
        selectedWeekdays.length
          ? selectedWeekdays
          : null,
      contractDurationCodes:
        csv(
          fd.get(
            'contractDurationCodes',
          ),
        ),
      pricingFactorCodes:
        csv(
          fd.get(
            'pricingFactorCodes',
          ),
        ),
      minimumActivities:
        numberOrNull(
          String(
            fd.get(
              'minimumActivities',
            ) ?? '',
          ),
        ),
      appliesToActivitySubtotal:
        fd.get(
          'appliesToActivitySubtotal',
        ) === 'on',
      firstBookingOnly:
        fd.get('firstBookingOnly') ===
        'on',
      stackable:
        fd.get('stackable') === 'on',
      priority:
        Number(
          fd.get('priority') ?? 0,
        ) || 0,
      active:
        fd.get('active') === 'on',
    };

    setBusy(
      discount
        ? `discount-${discount.id}`
        : 'discount-new',
    );

    try {
      if (discount) {
        await patchJson(
          `/staff/pricing/${workspace.policy.id}/workspace/discounts/${discount.id}`,
          body,
        );
        notify(
          `${body.name} updated.`,
        );
      } else {
        await postJson(
          `/staff/pricing/${workspace.policy.id}/workspace/discounts`,
          body,
        );
        form.reset();
        notify(
          `${body.name} added.`,
        );
      }

      setEditingDiscountId(null);
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to save discount',
      );
    } finally {
      setBusy('');
    }
  }

  async function removeDiscount(
    discount: Discount,
  ) {
    if (!workspace || readOnly || busy)
      return;

    setBusy(
      `discount-${discount.id}`,
    );

    try {
      await deleteJson(
        `/staff/pricing/${workspace.policy.id}/workspace/discounts/${discount.id}`,
      );
      notify(
        `${discount.name} removed from this draft.`,
      );
      await refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Unable to remove discount',
      );
    } finally {
      setBusy('');
    }
  }

  return (
    <StaffShell
      title="Pricing Policy"
      subtitle="Set what clients pay, why the price changes, and what each pricing rule means."
    >
      <div className="stack">
        <section className="panel pricing-guide">
          <div className="panel-heading">
            <div>
              <h2>How booking prices are built</h2>
              <p className="muted">
                Duration pays for booked caretaker time. Selected activities add their own charges. Recipient, timing and transport rules are then applied, followed by eligible discounts.
              </p>
            </div>
          </div>

          <div className="pricing-guide-grid">
            <div className="pricing-guide-card">
              <strong>1 · Duration</strong>
              <span>Base charge for the booked time.</span>
            </div>
            <div className="pricing-guide-card">
              <strong>2 · Activities</strong>
              <span>Each selected task or care activity can add a separate charge.</span>
            </div>
            <div className="pricing-guide-card">
              <strong>3 · Adjustments</strong>
              <span>Extra recipients and enabled timing rules adjust the care subtotal.</span>
            </div>
            <div className="pricing-guide-card">
              <strong>4 · Travel & discounts</strong>
              <span>Transport is added after distance is known. Eligible discounts reduce only their configured scope.</span>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Policy workspace</h2>
              <p className="muted">
                Published versions stay
                immutable. Retired versions
                can be restored safely as
                a new pricing version.
              </p>
            </div>
            <Link
              className="button"
              href="/pricing/services"
            >
              Service definitions
            </Link>
          </div>


            <div className="action-row">
              <button
                type="button"
                className="button"
                disabled={
                  !!busy ||
                  !workspace ||
                  workspace.policy.status !== 'ACTIVE'
                }
                onClick={async () => {
                  if (!workspace || busy) return;

                  setBusy('clone-policy');
                  setError('');
                  setSuccess('');

                  try {
                    const response =
                      await postJson<{
                        success: true;
                        data: Workspace;
                      }>(
                        `/staff/pricing/${workspace.policy.id}/workspace/clone`,
                        {},
                      );

                    await loadPolicies();
                    setPolicyId(
                      response.data.policy.id,
                    );
                    setWorkspace(
                      normalizeWorkspace(response.data),
                    );
                    setSuccess(
                      `Pricing policy v${response.data.policy.version} created with the full workspace copied.`,
                    );
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : 'Unable to create a complete pricing version.',
                    );
                  } finally {
                    setBusy('');
                  }
                }}
              >
                {busy === 'clone-policy'
                  ? 'Creating…'
                  : 'Create next pricing version'}
              </button>

              {workspace?.policy.status ===
              'RETIRED' ? (
                <button
                  type="button"
                  className="primary-button"
                  disabled={!!busy}
                  onClick={async () => {
                    if (!workspace || busy) return;

                    const sourceVersion =
                      workspace.policy.version;

                    const confirmed =
                      window.confirm(
                        `Reactivate pricing from v${sourceVersion}?\n\nCareTake will copy every pricing rule from v${sourceVersion} into a new version and make that new version active. The current active policy will be retired. Existing booking snapshots will not change.`,
                      );

                    if (!confirmed) return;

                    setBusy(
                      'reactivate-policy',
                    );
                    setError('');
                    setSuccess('');

                    try {
                      const response =
                        await postJson<{
                          success: true;
                          data: Workspace;
                        }>(
                          `/staff/pricing/${workspace.policy.id}/workspace/reactivate`,
                          {},
                        );

                      await loadPolicies();

                      setPolicyId(
                        response.data.policy.id,
                      );

                      setWorkspace(
                        normalizeWorkspace(
                          response.data,
                        ),
                      );

                      setSuccess(
                        `Pricing from v${sourceVersion} was restored as active policy v${response.data.policy.version}. Historical v${sourceVersion} remains unchanged.`,
                      );
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : 'Unable to reactivate this retired pricing policy.',
                      );
                    } finally {
                      setBusy('');
                    }
                  }}
                >
                  {busy ===
                  'reactivate-policy'
                    ? 'Restoring…'
                    : 'Reactivate as new version'}
                </button>
              ) : null}

              {workspace?.policy.status ===
              'DRAFT' ? (
                <button
                  type="button"
                  className="primary-button"
                  disabled={!!busy}
                  onClick={async () => {
                    if (!workspace || busy) return;

                    const confirmed =
                      window.confirm(
                        `Activate pricing policy v${workspace.policy.version}?\n\nThe current active policy will be retired. Existing booking snapshots will not change.`,
                      );

                    if (!confirmed) return;

                    setBusy(
                      'activate-policy',
                    );
                    setError('');
                    setSuccess('');

                    try {
                      const response =
                        await postJson<{
                          success: true;
                          data: Workspace;
                        }>(
                          `/staff/pricing/${workspace.policy.id}/workspace/activate`,
                          {},
                        );

                      setWorkspace(
                        normalizeWorkspace(response.data),
                      );
                      setSuccess(
                        `Pricing policy v${response.data.policy.version} is now active.`,
                      );
                      await loadPolicies();
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : 'Unable to activate pricing policy.',
                      );
                    } finally {
                      setBusy('');
                    }
                  }}
                >
                  {busy ===
                  'activate-policy'
                    ? 'Activating…'
                    : 'Activate this version'}
                </button>
              ) : null}
            </div>

          <label className="field">
            Policy version
            <select
              value={policyId}
              onChange={(e) =>
                setPolicyId(
                  e.target.value,
                )
              }
            >
              {policies.map(
                (policy) => (
                  <option
                    key={policy.id}
                    value={policy.id}
                  >
                    v{policy.version} ·{' '}
                    {policy.status}
                    {policy.name
                      ? ` · ${policy.name}`
                      : ''}
                  </option>
                ),
              )}
            </select>
          </label>
        </section>
        <nav className="pricing-subnav" aria-label="Pricing policy sections">
          <a href="#overview">Overview</a>
          <a href="#services">Services</a>
          <a href="#recurring">Recurring</a>
          <a href="#discounts">Discounts</a>
          <a href="#production">Transport & finance</a>
        </nav>

        {error ? (
          <section className="panel">
            <strong>
              Action required
            </strong>
            <p>{error}</p>
          </section>
        ) : null}

        {success ? (
          <section className="panel">
            <strong>Saved</strong>
            <p>{success}</p>
          </section>
        ) : null}

        {loading || !workspace ? (
          <section className="panel">
            <p className="muted">
              Loading pricing
              controls…
            </p>
          </section>
        ) : (
          <>
            {readOnly ? (
              <section className="panel">
                <strong>
                  Read-only policy
                </strong>
                <p className="muted">
                  Open or create a DRAFT
                  version to make changes.
                </p>
              </section>
            ) : null}

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Global controls
                  </h2>
                  <p className="muted">
                    These apply across
                    service calculations.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void savePolicySettings(
                    e.currentTarget,
                  );
                }}
              >
                <div className="form-grid">
                  <label className="field">
                    Policy name
                    <input
                      name="name"
                      defaultValue={
                        workspace.policy
                          .name ?? ''
                      }
                      disabled={readOnly}
                    />
                  </label>

                  <label className="field">
                    Maximum combined
                    discount %
                    <input
                      name="maximumCombinedDiscountPercent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      defaultValue={
                        workspace.policy
                          .maximumCombinedDiscountPercent ??
                        ''
                      }
                      disabled={readOnly}
                    />
                  </label>
                </div>

                {!readOnly ? (
                  <button
                    className="primary-button"
                    disabled={!!busy}
                  >
                    Save global controls
                  </button>
                ) : null}
              </form>
            </section>


            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Production controls
                  </h2>
                  <p className="muted">
                    Commission, contract thresholds,
                    transport allowances, settlement
                    rules and effective dates now live
                    in this Pricing Policy workspace.
                  </p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveProductionControls(
                    e.currentTarget,
                  );
                }}
              >
                <div className="form-grid">
                  <label className="field">
                    Currency
                    <input
                      name="currency"
                      defaultValue={
                        workspace.policy.currency
                      }
                      disabled={readOnly}
                    />
                  </label>

                  <label className="field">
                    Standard hourly rate
                    <input
                      name="standardHourlyRate"
                      type="number"
                      min="1"
                      defaultValue={
                        workspace.policy
                          .standardHourlyRate
                      }
                      disabled={readOnly}
                    />
                  </label>

                  <label className="field">
                    Legacy minimum booking minutes
                    <input
                      name="minimumBookingMinutes"
                      type="number"
                      min="1"
                      defaultValue={
                        workspace.policy
                          .minimumBookingMinutes
                      }
                      disabled={readOnly}
                    />
                  </label>

                  <label className="field">
                    CareTake commission %
                    <input
                      name="commissionPercent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      defaultValue={
                        workspace.policy
                          .commissionPercent ?? ''
                      }
                      disabled={readOnly}
                    />
                  </label>

                  <label className="field">
                    Effective from
                    <input
                      name="effectiveFrom"
                      type="date"
                      defaultValue={
                        workspace.policy
                          .effectiveFrom?.slice(
                            0,
                            10,
                          ) ?? ''
                      }
                      disabled={readOnly}
                    />
                  </label>

                  <label className="field">
                    Effective until
                    <input
                      name="effectiveUntil"
                      type="date"
                      defaultValue={
                        workspace.policy
                          .effectiveUntil?.slice(
                            0,
                            10,
                          ) ?? ''
                      }
                      disabled={readOnly}
                    />
                  </label>
                </div>

                <details
                  className="panel"
                  style={{
                    boxShadow: 'none',
                    marginTop: 16,
                  }}
                >
                  <summary>
                    <strong>
                      Contract finance
                    </strong>
                  </summary>

                  <div
                    className="form-grid"
                    style={{
                      marginTop: 14,
                    }}
                  >
                    <label className="field">
                      Three-day weekly rate
                      <input
                        name="threeDayWeeklyRate"
                        type="number"
                        min="1"
                        defaultValue={
                          workspace.policy
                            .threeDayWeeklyRate
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Five-day weekly rate
                      <input
                        name="fiveDayWeeklyRate"
                        type="number"
                        min="1"
                        defaultValue={
                          workspace.policy
                            .fiveDayWeeklyRate
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Minimum daily minutes
                      <input
                        name="contractMinimumDailyMinutes"
                        type="number"
                        min="1"
                        defaultValue={
                          workspace.policy
                            .contractMinimumDailyMinutes
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Normal paid daily minutes
                      <input
                        name="normalPaidDailyMinutes"
                        type="number"
                        min="1"
                        defaultValue={
                          workspace.policy
                            .normalPaidDailyMinutes
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Free daily threshold minutes
                      <input
                        name="freeDailyThresholdMinutes"
                        type="number"
                        min="1"
                        defaultValue={
                          workspace.policy
                            .freeDailyThresholdMinutes
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Overtime hourly rate
                      <input
                        name="contractOvertimeHourlyRate"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .contractOvertimeHourlyRate ??
                          ''
                        }
                        disabled={readOnly}
                      />
                    </label>
                  </div>
                </details>

                <details
                  className="panel"
                  style={{
                    boxShadow: 'none',
                    marginTop: 16,
                  }}
                >
                  <summary>
                    <strong>
                      Transport pricing
                    </strong>
                  </summary>

                  <div
                    className="form-grid"
                    style={{
                      marginTop: 14,
                    }}
                  >
                    <label className="field">
                      <span>Boda enabled</span>
                      <input
                        name="bodaEnabled"
                        type="checkbox"
                        defaultChecked={
                          workspace.policy
                            .transportPricingRules
                            ?.BODA?.enabled ??
                          false
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Boda minimum fare
                      <input
                        name="bodaMinimumFare"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .transportPricingRules?.BODA?.minimumFare ?? ''
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Boda base fare
                      <input
                        name="bodaBaseFare"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .transportPricingRules
                            ?.BODA?.baseFare ??
                          ''
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Boda per km
                      <input
                        name="bodaPerKm"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .transportPricingRules
                            ?.BODA?.perKm ??
                          ''
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Boda per minute
                      <input
                        name="bodaPerMinute"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .transportPricingRules?.BODA?.perMinute ?? ''
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      <span>
                        Own transport enabled
                      </span>
                      <input
                        name="ownTransportEnabled"
                        type="checkbox"
                        defaultChecked={
                          workspace.policy
                            .transportPricingRules?.OWN_TRANSPORT?.enabled ??
                          false
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Own transport minimum
                      <input
                        name="ownTransportMinimumFare"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .transportPricingRules?.OWN_TRANSPORT?.minimumFare ??
                          ''
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Own transport per km
                      <input
                        name="ownTransportPerKm"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .transportPricingRules?.OWN_TRANSPORT?.perKm ?? ''
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      <span>
                        Public taxi enabled
                      </span>
                      <input
                        name="publicTaxiEnabled"
                        type="checkbox"
                        defaultChecked={
                          workspace.policy
                            .transportPricingRules?.PUBLIC_TAXI?.enabled ??
                          false
                        }
                        disabled={readOnly}
                      />
                    </label>
                  </div>

                  <label className="field">
                    Public taxi fare bands
                    <textarea
                      name="publicTaxiFareBands"
                      rows={5}
                      defaultValue={
                        workspace.policy
                          .transportPricingRules?.PUBLIC_TAXI?.fareBands
                          ?.map(
                            (band) =>
                              `${band.maxDistanceKm}|${band.fare}`,
                          )
                          .join('\n') ??
                        ''
                      }
                      disabled={readOnly}
                      placeholder={'5|5000\n10|8000\n20|12000'}
                    />
                    <span className="muted">
                      One band per line:
                      maximum km | fare.
                    </span>
                  </label>
                </details>

                <details
                  className="panel"
                  style={{
                    boxShadow: 'none',
                    marginTop: 16,
                  }}
                >
                  <summary>
                    <strong>
                      Caretaker settlement
                    </strong>
                  </summary>

                  <div
                    className="form-grid"
                    style={{
                      marginTop: 14,
                    }}
                  >
                    <label className="field">
                      Settlement threshold
                      <input
                        name="settlementThresholdAmount"
                        type="number"
                        min="0"
                        defaultValue={
                          workspace.policy
                            .financeSettlementRules
                            ?.thresholdAmount ??
                          0
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Settlement deadline days
                      <input
                        name="settlementDeadlineDays"
                        type="number"
                        min="1"
                        max="30"
                        defaultValue={
                          workspace.policy
                            .financeSettlementRules
                            ?.settlementDeadlineDays ??
                          1
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      Grace period days
                      <input
                        name="gracePeriodDays"
                        type="number"
                        min="0"
                        max="30"
                        defaultValue={
                          workspace.policy
                            .financeSettlementRules
                            ?.gracePeriodDays ??
                          0
                        }
                        disabled={readOnly}
                      />
                    </label>

                    <label className="field">
                      <span>
                        Restrict matching when overdue
                      </span>
                      <input
                        name="restrictMatchingWhenOverdue"
                        type="checkbox"
                        defaultChecked={
                          workspace.policy
                            .financeSettlementRules
                            ?.restrictMatchingWhenOverdue ??
                          false
                        }
                        disabled={readOnly}
                      />
                    </label>
                  </div>
                </details>

                <label className="field">
                  Internal policy notes
                  <textarea
                    name="notes"
                    rows={3}
                    defaultValue={
                      workspace.policy.notes ??
                      ''
                    }
                    disabled={readOnly}
                  />
                </label>

                {!readOnly ? (
                  <button
                    className="primary-button"
                    disabled={!!busy}
                  >
                    {busy ===
                    'production-controls'
                      ? 'Saving…'
                      : 'Save production controls'}
                  </button>
                ) : null}
              </form>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Services & pricing
                  </h2>
                  <p className="muted">
                    Duration rules,
                    activity limits and
                    task/activity pricing
                    stay together by
                    service.
                  </p>
                </div>
              </div>

              <div className="stack">
                {SERVICES.map(
                  (serviceType) => {
                    const row =
                      byService.get(
                        serviceType,
                      );
                    const factors =
                      factorsByService.get(
                        serviceType,
                      ) ?? [];

                    return (
                      <details
                        className="panel"
                        key={serviceType}
                        open={
                          serviceType ===
                          'BABY_CARE'
                        }
                      >
                        <summary>
                          <strong>
                            {
                              SERVICE_LABELS[
                                serviceType
                              ]
                            }
                          </strong>
                          <span className="muted">
                            {' '}
                            · {factors.length}{' '}
                            pricing item
                            {factors.length === 1
                              ? ''
                              : 's'}
                          </span>
                        </summary>

                        <form
                          style={{
                            marginTop: 18,
                          }}
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveService(
                              serviceType,
                              e.currentTarget,
                            );
                          }}
                        >
                          <div className="form-grid">
                            <label className="field">
                              Minimum duration
                              (minutes)
                              <input
                                name="minimumDurationMinutes"
                                type="number"
                                min="0"
                                defaultValue={
                                  row?.minimumDurationMinutes ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>

                            <label className="field">
                              Duration increment
                              (minutes)
                              <input
                                name="durationIncrementMinutes"
                                type="number"
                                min="1"
                                defaultValue={
                                  row?.durationIncrementMinutes ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>

                            <label className="field">
                              Minimum activities
                              <input
                                name="minimumActivities"
                                type="number"
                                min="0"
                                defaultValue={
                                  row?.minimumActivities ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>

                            <label className="field">
                              Maximum activities
                              <input
                                name="maximumActivities"
                                type="number"
                                min="0"
                                defaultValue={
                                  row?.maximumActivities ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>

                            <label className="field">
                              Maximum chargeable
                              activities
                              <input
                                name="maximumChargeableActivities"
                                type="number"
                                min="0"
                                defaultValue={
                                  row?.maximumChargeableActivities ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>

                            <label className="field">
                              Additional-recipient
                              pricing
                              <select
                                name="additionalRecipientMode"
                                defaultValue={
                                  row?.additionalRecipientMode ??
                                  'NONE'
                                }
                                disabled={
                                  readOnly
                                }
                              >
                                <option value="NONE">
                                  No adjustment
                                </option>
                                <option value="FIXED">
                                  Fixed UGX
                                </option>
                                <option value="PERCENT">
                                  Percentage
                                </option>
                              </select>
                            </label>

                            <label className="field">
                              Additional-recipient
                              value
                              <input
                                name="additionalRecipientValue"
                                type="number"
                                min="0"
                                step="0.01"
                                defaultValue={
                                  row?.additionalRecipientValue ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>
                          </div>

                          {!readOnly ? (
                            <button
                              className="primary-button"
                              disabled={!!busy}
                            >
                              {busy ===
                              `service-${serviceType}`
                                ? 'Saving…'
                                : 'Save service rules'}
                            </button>
                          ) : null}
                        </form>

                        <div
                          className="stack"
                          style={{
                            marginTop: 22,
                          }}
                        >
                          {factors.map(
                            (factor) => (
                              <div
                                className="queue-row"
                                key={
                                  factor.id
                                }
                              >
                                <div>
                                  <strong>
                                    {
                                      factor.displayName
                                    }
                                  </strong>
                                  <div className="muted">
                                    {
                                      factor.pricingMethod
                                    }
                                    {factor.amount !=
                                    null
                                      ? ` · ${factor.amount}`
                                      : ''}
                                    {factor.estimatedMinutes !=
                                    null
                                      ? ` · ${factor.estimatedMinutes} min`
                                      : ''}
                                    {factor.options
                                      .length
                                      ? ` · ${factor.options.length} bands`
                                      : ''}
                                  </div>
                                </div>

                                {!readOnly ? (
                                  <div className="action-row">
                                    <button
                                      type="button"
                                      className="button"
                                      onClick={() =>
                                        setEditingFactorId(
                                          editingFactorId ===
                                            factor.id
                                            ? null
                                            : factor.id,
                                        )
                                      }
                                    >
                                      {editingFactorId ===
                                      factor.id
                                        ? 'Close'
                                        : 'Edit'}
                                    </button>
                                    <button
                                      type="button"
                                      className="button"
                                      disabled={
                                        !!busy
                                      }
                                      onClick={() =>
                                        void removeFactor(
                                          factor,
                                        )
                                      }
                                    >
                                      Remove
                                    </button>
                                  </div>
                                ) : null}

                                {editingFactorId ===
                                factor.id ? (
                                  <div
                                    style={{
                                      width:
                                        '100%',
                                    }}
                                  >
                                    <FactorForm
                                      serviceType={
                                        serviceType
                                      }
                                      factor={
                                        factor
                                      }
                                      disabled={
                                        readOnly
                                      }
                                      busy={
                                        busy ===
                                        `factor-${factor.id}`
                                      }
                                      onSubmit={(
                                        form,
                                      ) =>
                                        saveFactor(
                                          form,
                                          factor,
                                        )
                                      }
                                    />
                                  </div>
                                ) : null}
                              </div>
                            ),
                          )}
                        </div>

                        {!readOnly ? (
                          <details
                            style={{
                              marginTop: 18,
                            }}
                          >
                            <summary>
                              <strong>
                                + Add pricing item
                              </strong>
                            </summary>
                            <FactorForm
                              serviceType={
                                serviceType
                              }
                              disabled={
                                readOnly
                              }
                              busy={
                                busy ===
                                'factor-new'
                              }
                              onSubmit={
                                saveFactor
                              }
                            />
                          </details>
                        ) : null}
                      </details>
                    );
                  },
                )}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Recurring care durations
                  </h2>
                  <p className="muted">
                    These options come
                    from policy. Mobile
                    should not hard-code
                    1, 2 or 3 months.
                  </p>
                </div>
              </div>

              {workspace.contractDurations
                .length === 0 ? (
                <p className="muted">
                  This draft has no
                  recurring durations yet.
                  Copy them from the
                  previous policy or add
                  them in the next draft
                  creation flow.
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveDurations(
                      e.currentTarget,
                    );
                  }}
                >
                  <div className="stack">
                    {workspace.contractDurations.map(
                      (
                        duration,
                        index,
                      ) => (
                        <div
                          className="queue-row"
                          key={
                            duration.code
                          }
                        >
                          <div
                            className="form-grid"
                            style={{
                              width:
                                '100%',
                            }}
                          >
                            <label className="field">
                              Label
                              <input
                                name={`duration-label-${index}`}
                                defaultValue={
                                  duration.label
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>
                            <label className="field">
                              Months
                              <input
                                name={`duration-months-${index}`}
                                type="number"
                                min="1"
                                defaultValue={
                                  duration.months
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>
                            <label className="field">
                              Discount type
                              <select
                                name={`duration-type-${index}`}
                                defaultValue={
                                  duration.discountType ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              >
                                <option value="">
                                  None
                                </option>
                                <option value="PERCENT">
                                  Percentage
                                </option>
                                <option value="FIXED">
                                  Fixed UGX
                                </option>
                              </select>
                            </label>
                            <label className="field">
                              Discount value
                              <input
                                name={`duration-value-${index}`}
                                type="number"
                                min="0"
                                step="0.01"
                                defaultValue={
                                  duration.discountValue ??
                                  ''
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>
                            <label className="field">
                              <span>
                                Available
                              </span>
                              <input
                                name={`duration-active-${index}`}
                                type="checkbox"
                                defaultChecked={
                                  duration.active
                                }
                                disabled={
                                  readOnly
                                }
                              />
                            </label>
                          </div>
                        </div>
                      ),
                    )}
                  </div>

                  {!readOnly ? (
                    <button
                      className="primary-button"
                      disabled={!!busy}
                      style={{
                        marginTop: 14,
                      }}
                    >
                      {busy ===
                      'durations'
                        ? 'Saving…'
                        : 'Save recurring durations'}
                    </button>
                  ) : null}
                </form>
              )}
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    Discounts & campaigns
                  </h2>
                  <p className="muted">
                    Target service, day,
                    date range, recurring
                    duration or specific
                    pricing items.
                  </p>
                </div>
              </div>

              <div className="stack">
                {workspace.discounts.map(
                  (discount) => (
                    <div
                      className="panel"
                      style={{
                        boxShadow: 'none',
                      }}
                      key={discount.id}
                    >
                      <div className="panel-heading">
                        <div>
                          <strong>
                            {discount.name}
                          </strong>
                          <div className="muted">
                            {discount.discountType ===
                            'PERCENT'
                              ? `${discount.value}%`
                              : `UGX ${discount.value}`}
                            {discount.startsAt
                              ? ` · from ${localDate(discount.startsAt)}`
                              : ''}
                            {discount.endsAt
                              ? ` to ${localDate(discount.endsAt)}`
                              : ''}
                          </div>
                        </div>

                        {!readOnly ? (
                          <div className="action-row">
                            <button
                              type="button"
                              className="button"
                              onClick={() =>
                                setEditingDiscountId(
                                  editingDiscountId ===
                                    discount.id
                                    ? null
                                    : discount.id,
                                )
                              }
                            >
                              {editingDiscountId ===
                              discount.id
                                ? 'Close'
                                : 'Edit'}
                            </button>
                            <button
                              type="button"
                              className="button"
                              disabled={!!busy}
                              onClick={() =>
                                void removeDiscount(
                                  discount,
                                )
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {editingDiscountId ===
                      discount.id ? (
                        <DiscountForm
                          discount={
                            discount
                          }
                          disabled={
                            readOnly
                          }
                          busy={
                            busy ===
                            `discount-${discount.id}`
                          }
                          onSubmit={(
                            form,
                          ) =>
                            saveDiscount(
                              form,
                              discount,
                            )
                          }
                        />
                      ) : null}
                    </div>
                  ),
                )}
              </div>

              {!readOnly ? (
                <details
                  style={{
                    marginTop: 18,
                  }}
                >
                  <summary>
                    <strong>
                      + Add discount or
                      campaign
                    </strong>
                  </summary>
                  <DiscountForm
                    disabled={readOnly}
                    busy={
                      busy ===
                      'discount-new'
                    }
                    onSubmit={
                      saveDiscount
                    }
                  />
                </details>
              ) : null}
            </section>
          </>
        )}
      </div>
    </StaffShell>
  );
}

function FactorForm({
  serviceType,
  factor,
  disabled,
  busy,
  onSubmit,
}: {
  serviceType: ServiceType;
  factor?: Factor;
  disabled: boolean;
  busy: boolean;
  onSubmit(
    form: HTMLFormElement,
  ): void | Promise<void>;
}) {
  const bands =
    factor?.options
      ?.map((option) =>
        [
          option.code,
          option.label,
          option.minimumQuantity ?? '',
          option.maximumQuantity ?? '',
          option.priceAdjustment ?? '',
          option.estimatedMinutes ?? '',
        ].join('|'),
      )
      .join(', ') ?? '';

  return (
    <form
      style={{ marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit(
          e.currentTarget,
        );
      }}
    >
      <input
        type="hidden"
        name="serviceType"
        value={serviceType}
      />

      <div className="form-grid">
        <label className="field">
          Client-facing name
          <input
            name="displayName"
            required
            defaultValue={
              factor?.displayName ?? ''
            }
            disabled={disabled}
            placeholder="Bedroom cleaning"
          />
        </label>

        <label className="field">
          Internal code
          <input
            name="code"
            required
            defaultValue={
              factor?.code ?? ''
            }
            disabled={disabled}
            placeholder="HOME_BEDROOM_CLEANING"
          />
        </label>

        <label className="field">
          Service item code
          <input
            name="serviceItemCode"
            defaultValue={
              factor?.serviceItemCode ??
              ''
            }
            disabled={disabled}
            placeholder="Optional link to Service Definition"
          />
        </label>

        <label className="field">
          Kind
          <select
            name="factorType"
            defaultValue={
              factor?.factorType ??
              (serviceType ===
              'HOME_CARE'
                ? 'TASK'
                : 'ACTIVITY')
            }
            disabled={disabled}
          >
            <option value="ACTIVITY">
              Activity
            </option>
            <option value="TASK">
              Task
            </option>
            <option value="RECIPIENT">
              Recipient
            </option>
            <option value="SUPPORT">
              Support
            </option>
            <option value="SCHEDULE">
              Schedule
            </option>
            <option value="SUPPLY">
              Supplies
            </option>
            <option value="ADDON">
              Add-on
            </option>
          </select>
        </label>

        <label className="field">
          Pricing method
          <select
            name="pricingMethod"
            defaultValue={
              factor?.pricingMethod ??
              'FIXED'
            }
            disabled={disabled}
          >
            <option value="INCLUDED">
              Included
            </option>
            <option value="FIXED">
              Fixed
            </option>
            <option value="PER_UNIT">
              Per unit
            </option>
            <option value="PER_RECIPIENT">
              Per recipient
            </option>
            <option value="PER_HOUR">
              Per hour
            </option>
            <option value="PER_OCCURRENCE">
              Per occurrence
            </option>
            <option value="PERCENT">
              Percentage
            </option>
          </select>
        </label>

        <label className="field">
          Amount
          <input
            name="amount"
            type="number"
            min="0"
            step="0.01"
            defaultValue={
              factor?.amount ?? ''
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          Estimated minutes
          <input
            name="estimatedMinutes"
            type="number"
            min="0"
            defaultValue={
              factor?.estimatedMinutes ??
              ''
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          Minimum quantity
          <input
            name="minimumQuantity"
            type="number"
            min="0"
            defaultValue={
              factor?.minimumQuantity ??
              ''
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          Maximum quantity
          <input
            name="maximumQuantity"
            type="number"
            min="0"
            defaultValue={
              factor?.maximumQuantity ??
              ''
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          Sort order
          <input
            name="sortOrder"
            type="number"
            defaultValue={
              factor?.sortOrder ?? 0
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          <span>Available</span>
          <input
            name="active"
            type="checkbox"
            defaultChecked={
              factor?.active ?? true
            }
            disabled={disabled}
          />
        </label>
      </div>

      <label className="field">
        Description
        <textarea
          name="description"
          rows={2}
          defaultValue={
            factor?.description ?? ''
          }
          disabled={disabled}
        />
      </label>

      <label className="field">
        Quantity bands
        <textarea
          name="bands"
          rows={3}
          defaultValue={bands}
          disabled={disabled}
          placeholder="IRON_1_10|1–10 items|1|10|0|20, IRON_11_20|11–20 items|11|20|5000|30"
        />
        <span className="muted">
          Optional. Format each band:
          code | label | min | max |
          price adjustment | estimated
          minutes. Separate bands with
          commas.
        </span>
      </label>

      {!disabled ? (
        <button
          className="primary-button"
          disabled={busy}
        >
          {busy
            ? 'Saving…'
            : factor
              ? 'Save pricing item'
              : 'Add pricing item'}
        </button>
      ) : null}
    </form>
  );
}

function DiscountForm({
  discount,
  disabled,
  busy,
  onSubmit,
}: {
  discount?: Discount;
  disabled: boolean;
  busy: boolean;
  onSubmit(
    form: HTMLFormElement,
  ): void | Promise<void>;
}) {
  const serviceSet = new Set(
    discount?.serviceTypes ?? [],
  );
  const weekdaySet = new Set(
    discount?.weekdays ?? [],
  );

  return (
    <form
      style={{ marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit(
          e.currentTarget,
        );
      }}
    >
      <div className="form-grid">
        <label className="field">
          Name
          <input
            name="name"
            required
            defaultValue={
              discount?.name ?? ''
            }
            disabled={disabled}
            placeholder="Tuesday Home Care"
          />
        </label>

        <label className="field">
          Type
          <select
            name="discountType"
            defaultValue={
              discount?.discountType ??
              'PERCENT'
            }
            disabled={disabled}
          >
            <option value="PERCENT">
              Percentage
            </option>
            <option value="FIXED">
              Fixed UGX
            </option>
          </select>
        </label>

        <label className="field">
          Value
          <input
            name="value"
            type="number"
            min="0"
            step="0.01"
            required
            defaultValue={
              discount?.value ?? ''
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          Starts
          <input
            name="startsAt"
            type="date"
            defaultValue={localDate(
              discount?.startsAt,
            )}
            disabled={disabled}
          />
        </label>

        <label className="field">
          Ends
          <input
            name="endsAt"
            type="date"
            defaultValue={localDate(
              discount?.endsAt,
            )}
            disabled={disabled}
          />
        </label>

        <label className="field">
          Priority
          <input
            name="priority"
            type="number"
            defaultValue={
              discount?.priority ?? 0
            }
            disabled={disabled}
          />
        </label>

        <label className="field">
          Minimum selected activities
          <input
            name="minimumActivities"
            type="number"
            min="1"
            defaultValue={
              discount?.minimumActivities ?? ''
            }
            disabled={disabled}
            placeholder="Example: 4"
          />
          <span className="muted">
            Leave blank for a normal discount. Set a number to unlock activity-count discounts.
          </span>
        </label>

        <label className="field">
          <span>
            Apply only to activity subtotal
          </span>
          <input
            name="appliesToActivitySubtotal"
            type="checkbox"
            defaultChecked={
              discount?.appliesToActivitySubtotal ?? false
            }
            disabled={disabled}
          />
          <span className="muted">
            Recommended for high-activity discounts so duration and transport are not discounted.
          </span>
        </label>
      </div>

      <label className="field">
        Description
        <textarea
          name="description"
          rows={2}
          defaultValue={
            discount?.description ?? ''
          }
          disabled={disabled}
        />
      </label>

      <div className="field">
        <span>Services</span>
        <div className="action-row">
          {SERVICES.map((service) => (
            <label key={service}>
              <input
                name={`service-${service}`}
                type="checkbox"
                defaultChecked={serviceSet.has(
                  service,
                )}
                disabled={disabled}
              />{' '}
              {SERVICE_LABELS[service]}
            </label>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Days</span>
        <div className="action-row">
          {WEEKDAYS.map(
            ([value, label]) => (
              <label key={value}>
                <input
                  name={`weekday-${value}`}
                  type="checkbox"
                  defaultChecked={weekdaySet.has(
                    Number(value),
                  )}
                  disabled={disabled}
                />{' '}
                {label}
              </label>
            ),
          )}
        </div>
      </div>

      <div className="form-grid">
        <label className="field">
          Recurring duration codes
          <input
            name="contractDurationCodes"
            defaultValue={
              discount?.contractDurationCodes?.join(
                ', ',
              ) ?? ''
            }
            disabled={disabled}
            placeholder="1_MONTH, 3_MONTH"
          />
        </label>

        <label className="field">
          Pricing item codes
          <input
            name="pricingFactorCodes"
            defaultValue={
              discount?.pricingFactorCodes?.join(
                ', ',
              ) ?? ''
            }
            disabled={disabled}
            placeholder="HOME_IRONING"
          />
        </label>
      </div>

      <div className="action-row">
        <label>
          <input
            name="firstBookingOnly"
            type="checkbox"
            defaultChecked={
              discount?.firstBookingOnly ??
              false
            }
            disabled={disabled}
          />{' '}
          First booking only
        </label>

        <label>
          <input
            name="stackable"
            type="checkbox"
            defaultChecked={
              discount?.stackable ??
              false
            }
            disabled={disabled}
          />{' '}
          Can combine with other
          eligible savings
        </label>

        <label>
          <input
            name="active"
            type="checkbox"
            defaultChecked={
              discount?.active ?? true
            }
            disabled={disabled}
          />{' '}
          Active
        </label>
      </div>

      {!disabled ? (
        <button
          className="primary-button"
          disabled={busy}
          style={{ marginTop: 14 }}
        >
          {busy
            ? 'Saving…'
            : discount
              ? 'Save discount'
              : 'Add discount'}
        </button>
      ) : null}
    </form>
  );
}
