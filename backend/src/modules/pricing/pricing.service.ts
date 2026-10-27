// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_PRICING_BACKBONE_V2_1
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingMode,
  PriceCalculationType,
  PricingPolicyStatus,
  Prisma,
  Role,
  ServiceType,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  CreatePricingPolicyDto,
} from './dto/create-pricing-policy.dto';

import {
  parseDistanceAllowanceRules,
} from './distance-allowance.rules';

export interface HourlyBookingQuote {
  pricingPolicyId: string;
  policyVersion: number;
  calculationType: PriceCalculationType;
  currency: string;
  durationMinutes: number;
  billableMinutes: number;
  appliedHourlyRate: number | null;
  baseAmount: number;
  adjustmentsAmount: number;
  finalAmount: number;
  calculationDetails: Prisma.InputJsonValue;
}

export interface BookingQuoteInput {
  serviceType: ServiceType;
  durationMinutes: number;
  activityNames?: string[];
  activitySelections?: Array<{
    code: string;
    quantity: number;
  }>;
  recipientCount?: number;
  bookingMode?: BookingMode;
  requestedStartAt?: string;
}

interface AuditContext {
  ipAddress?: string;
  userAgent?: string;
}

export interface ContractPricingRulesV1 {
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
}

export const DEFAULT_CONTRACT_PRICING_RULES: ContractPricingRulesV1 = {
  model: 'CONTRACT_PRICING_V1',

  durations: {
    ONE_MONTH: true,
    TWO_MONTHS: true,
    THREE_MONTHS: true,
  },

  frequencies: {
    THREE_DAYS_WEEK: true,
    FIVE_DAYS_WEEK: true,
  },
};

export function parseContractPricingRules(
  value:
    | Prisma.JsonValue
    | Prisma.InputJsonValue
    | null
    | undefined,
): ContractPricingRulesV1 {
  /*
   * Policies created before contractPricingRules existed
   * retain the original MVP1 contract offerings.
   */
  if (value === null || value === undefined) {
    return DEFAULT_CONTRACT_PRICING_RULES;
  }

  if (
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw new BadRequestException({
      code: 'INVALID_CONTRACT_PRICING_RULES',
      message: 'Contract pricing rules must be an object.',
    });
  }

  const raw =
    value as Record<string, unknown>;

  if (
    raw.model !==
    'CONTRACT_PRICING_V1'
  ) {
    throw new BadRequestException({
      code: 'INVALID_CONTRACT_PRICING_RULES',
      message: 'Unsupported contract pricing rules model.',
    });
  }

  const durations =
    raw.durations;

  const frequencies =
    raw.frequencies;

  if (
    !durations ||
    typeof durations !== 'object' ||
    Array.isArray(durations) ||
    !frequencies ||
    typeof frequencies !== 'object' ||
    Array.isArray(frequencies)
  ) {
    throw new BadRequestException({
      code: 'INVALID_CONTRACT_PRICING_RULES',
      message: 'Contract pricing rules are incomplete.',
    });
  }

  const durationRules =
    durations as Record<string, unknown>;

  const frequencyRules =
    frequencies as Record<string, unknown>;

  const requiredBooleans: Array<
    [string, unknown]
  > = [
    [
      'ONE_MONTH',
      durationRules.ONE_MONTH,
    ],
    [
      'TWO_MONTHS',
      durationRules.TWO_MONTHS,
    ],
    [
      'THREE_MONTHS',
      durationRules.THREE_MONTHS,
    ],
    [
      'THREE_DAYS_WEEK',
      frequencyRules.THREE_DAYS_WEEK,
    ],
    [
      'FIVE_DAYS_WEEK',
      frequencyRules.FIVE_DAYS_WEEK,
    ],
  ];

  for (
    const [field, fieldValue]
    of requiredBooleans
  ) {
    if (
      typeof fieldValue !==
      'boolean'
    ) {
      throw new BadRequestException({
        code: 'INVALID_CONTRACT_PRICING_RULES',
        message:
          `Contract pricing rule ${field} must be true or false.`,
      });
    }
  }

  const parsed: ContractPricingRulesV1 = {
    model:
      'CONTRACT_PRICING_V1',

    durations: {
      ONE_MONTH:
        durationRules.ONE_MONTH as boolean,

      TWO_MONTHS:
        durationRules.TWO_MONTHS as boolean,

      THREE_MONTHS:
        durationRules.THREE_MONTHS as boolean,
    },

    frequencies: {
      THREE_DAYS_WEEK:
        frequencyRules.THREE_DAYS_WEEK as boolean,

      FIVE_DAYS_WEEK:
        frequencyRules.FIVE_DAYS_WEEK as boolean,
    },
  };

  if (
    !parsed.durations.ONE_MONTH &&
    !parsed.durations.TWO_MONTHS &&
    !parsed.durations.THREE_MONTHS
  ) {
    throw new BadRequestException({
      code: 'INVALID_CONTRACT_PRICING_RULES',
      message:
        'At least one contract duration must be enabled.',
    });
  }

  if (
    !parsed.frequencies.THREE_DAYS_WEEK &&
    !parsed.frequencies.FIVE_DAYS_WEEK
  ) {
    throw new BadRequestException({
      code: 'INVALID_CONTRACT_PRICING_RULES',
      message:
        'At least one contract frequency must be enabled.',
    });
  }

  return parsed;
}

interface ValidatedPricingValues {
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
    Prisma.InputJsonValue | null;

  commissionPercent:
    Prisma.Decimal | null;

  effectiveFrom:
    Date | null;

  effectiveUntil:
    Date | null;

  notes:
    string | null;

  transportPricingRules:
    Prisma.InputJsonValue | null;

  financeSettlementRules:
    Prisma.InputJsonValue | null;
}

@Injectable()
export class PricingService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async getActivePolicy() {
    const now =
      new Date();

    const policy =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,

          AND: [
            {
              OR: [
                {
                  effectiveFrom:
                    null,
                },
                {
                  effectiveFrom: {
                    lte: now,
                  },
                },
              ],
            },
            {
              OR: [
                {
                  effectiveUntil:
                    null,
                },
                {
                  effectiveUntil: {
                    gt: now,
                  },
                },
              ],
            },
          ],
        },

        orderBy: {
          version:
            'desc',
        },
      });

    if (!policy) {
      throw new NotFoundException({
        code:
          'ACTIVE_PRICING_POLICY_NOT_FOUND',

        message:
          'No active pricing policy is configured.',
      });
    }

    return policy;
  }

  async listPolicies() {
    return this.prisma.pricingPolicy.findMany({
      orderBy: {
        version:
          'desc',
      },
    });
  }

  async getHourlyBookingQuote(
    durationMinutes: number,
  ): Promise<HourlyBookingQuote> {
    if (
      !Number.isInteger(
        durationMinutes,
      ) ||
      durationMinutes <= 0
    ) {
      throw new BadRequestException({
        code:
          'DURATION_OUT_OF_RANGE',

        message:
          'Duration must be a positive whole number of minutes.',
      });
    }

    if (
      durationMinutes >
      9 * 60
    ) {
      throw new BadRequestException({
        code:
          'DURATION_OUT_OF_RANGE',

        message:
          'Ordinary single bookings may not exceed 9 hours.',
      });
    }

    const policy =
      await this.getActivePolicy();

    if (
      durationMinutes <
      policy.minimumBookingMinutes
    ) {
      throw new BadRequestException({
        code:
          'BOOKING_BELOW_MINIMUM_DURATION',

        message:
          `Minimum booking duration is ${policy.minimumBookingMinutes} minutes.`,
      });
    }

    /*
     * MVP1:
     * exactly nine requested hours means the ninth hour is free.
     */
    const ninthHourFreeApplied =
      durationMinutes ===
      9 * 60;

    const freeMinutes =
      ninthHourFreeApplied
        ? 60
        : 0;

    const billableMinutes =
      Math.max(
        durationMinutes -
          freeMinutes,

        policy.minimumBookingMinutes,
      );

    const baseAmount =
      Math.round(
        (
          policy.standardHourlyRate *
          billableMinutes
        ) / 60,
      );

    const adjustmentsAmount =
      0;

    const finalAmount =
      baseAmount +
      adjustmentsAmount;

    return {
      pricingPolicyId:
        policy.id,

      policyVersion:
        policy.version,

      calculationType:
        PriceCalculationType.HOURLY,

      currency:
        policy.currency,

      durationMinutes,

      billableMinutes,

      appliedHourlyRate:
        policy.standardHourlyRate,

      baseAmount,

      adjustmentsAmount,

      finalAmount,

      calculationDetails: {
        policyVersion:
          policy.version,

        calculation:
          'HOURLY',

        requestedDurationMinutes:
          durationMinutes,

        requestedHours:
          durationMinutes / 60,

        billableMinutes,

        billableHours:
          billableMinutes / 60,

        freeMinutes,

        freeHours:
          freeMinutes / 60,

        ninthHourFreeApplied,

        minimumBookingMinutes:
          policy.minimumBookingMinutes,

        standardHourlyRate:
          policy.standardHourlyRate,

        shortSessionRulesApplied:
          false,
      },
    };
  }


  async getBookingQuote(
    input: BookingQuoteInput,
  ): Promise<HourlyBookingQuote> {
    const durationMinutes =
      Math.round(input.durationMinutes);

    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes <= 0 ||
      durationMinutes > 9 * 60
    ) {
      throw new BadRequestException({
        code: 'DURATION_OUT_OF_RANGE',
        message: 'Choose a valid booking duration up to 9 hours.',
      });
    }

    const policy =
      await this.getActivePolicy();

    const [
      servicePolicy,
      factors,
      discounts,
    ] = await Promise.all([
      this.prisma.pricingServicePolicy.findFirst({
        where: {
          pricingPolicyId: policy.id,
          serviceType: input.serviceType,
          active: true,
        },
      }),

      this.prisma.pricingFactor.findMany({
        where: {
          pricingPolicyId: policy.id,
          serviceType: input.serviceType,
          active: true,
        },
        include: {
          options: {
            where: { active: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: [
          { sortOrder: 'asc' },
          { displayName: 'asc' },
        ],
      }),

      this.prisma.pricingDiscountRule.findMany({
        where: {
          pricingPolicyId: policy.id,
          active: true,
        },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'asc' },
        ],
      }),
    ]);

    const minimumMinutes =
      servicePolicy?.minimumDurationMinutes ??
      policy.minimumBookingMinutes;

    if (durationMinutes < minimumMinutes) {
      throw new BadRequestException({
        code: 'BOOKING_BELOW_MINIMUM_DURATION',
        message:
          'Choose at least ' +
          minimumMinutes +
          ' minutes for this service.',
      });
    }

    const increment =
      servicePolicy?.durationIncrementMinutes;

    if (
      increment != null &&
      increment > 0 &&
      durationMinutes % increment !== 0
    ) {
      throw new BadRequestException({
        code: 'DURATION_INCREMENT_INVALID',
        message:
          'Choose care time in ' +
          increment +
          '-minute increments.',
      });
    }

    const ninthHourFreeApplied =
      durationMinutes === 9 * 60;

    const freeMinutes =
      ninthHourFreeApplied ? 60 : 0;

    const billableMinutes =
      Math.max(
        durationMinutes - freeMinutes,
        minimumMinutes,
      );

    const durationAmount =
      Math.round(
        (
          policy.standardHourlyRate *
          billableMinutes
        ) / 60,
      );

    const normalize = (value: string) =>
      value.trim().toLocaleLowerCase();

    const selectedNames = [
      ...new Set(
        (input.activityNames ?? [])
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ];

    const structuredSelections =
      (input.activitySelections ?? [])
        .map((selection) => ({
          code: selection.code.trim(),
          quantity: Math.round(selection.quantity),
        }))
        .filter(
          (selection) =>
            selection.code.length > 0 &&
            Number.isInteger(selection.quantity) &&
            selection.quantity > 0,
        );

    const activityFactors =
      factors.filter((factor) =>
        [
          'ACTIVITY',
          'TASK',
          'SUPPORT',
          'SUPPLY',
          'ADDON',
        ].includes(String(factor.factorType)),
      );

    const byName =
      new Map(
        activityFactors.map((factor) => [
          normalize(factor.displayName),
          factor,
        ]),
      );

    const byCode =
      new Map<string, (typeof activityFactors)[number]>();

    for (const factor of activityFactors) {
      byCode.set(factor.code, factor);

      if (factor.serviceItemCode) {
        byCode.set(
          factor.serviceItemCode,
          factor,
        );
      }
    }

    const recipientCount =
      Math.max(
        0,
        input.recipientCount ?? 1,
      );

    function amountOf(value: unknown) {
      const number = Number(value ?? 0);
      return Number.isFinite(number)
        ? number
        : 0;
    }

    const selections =
      structuredSelections.length > 0
        ? structuredSelections.map((selection) => ({
            factor:
              byCode.get(selection.code) ?? null,
            requestedName:
              selection.code,
            quantity:
              selection.quantity,
          }))
        : selectedNames.map((name) => ({
            factor:
              byName.get(normalize(name)) ?? null,
            requestedName:
              name,
            quantity:
              1,
          }));

    const selectedActivities =
      selections.map((selection) => {
        const factor =
          selection.factor;

        if (!factor) {
          throw new BadRequestException({
            code: 'ACTIVITY_PRICING_NOT_CONFIGURED',
            message:
              'Pricing is not configured for "' +
              selection.requestedName +
              '". Please refresh the service options.',
          });
        }

        const minimumQuantity =
          factor.minimumQuantity ?? 1;
        const maximumQuantity =
          factor.maximumQuantity ?? 100;
        const quantity =
          selection.quantity;

        if (
          quantity < minimumQuantity ||
          quantity > maximumQuantity
        ) {
          throw new BadRequestException({
            code: 'ACTIVITY_QUANTITY_INVALID',
            message:
              factor.displayName +
              ' quantity must be between ' +
              minimumQuantity +
              ' and ' +
              maximumQuantity +
              '.',
          });
        }

        const amount =
          amountOf(factor.amount);

        let charge = 0;

        switch (factor.pricingMethod) {
          case 'INCLUDED':
            charge = 0;
            break;
          case 'FIXED':
            charge = amount;
            break;
          case 'PER_HOUR':
            charge =
              Math.round(
                amount *
                  (durationMinutes / 60),
              );
            break;
          case 'PER_RECIPIENT':
            charge =
              Math.round(
                amount *
                  Math.max(recipientCount, 1),
              );
            break;
          case 'PERCENT':
            charge =
              Math.round(
                durationAmount *
                  (amount / 100),
              );
            break;
          case 'PER_UNIT':
          case 'PER_OCCURRENCE':
            charge =
              Math.round(
                amount * quantity,
              );
            break;
          default:
            charge = 0;
        }

        return {
          code: factor.code,
          serviceItemCode:
            factor.serviceItemCode,
          name:
            factor.displayName,
          pricingMethod:
            factor.pricingMethod,
          configuredAmount:
            amount,
          quantity,
          estimatedMinutes:
            factor.estimatedMinutes != null
              ? factor.estimatedMinutes * quantity
              : null,
          charge:
            Math.max(
              0,
              Math.round(charge),
            ),
        };
      });

    const activitySubtotal =
      selectedActivities.reduce(
        (total, row) =>
          total + row.charge,
        0,
      );

    const now =
      new Date();

    const requestedStartAt =
      input.requestedStartAt
        ? new Date(input.requestedStartAt)
        : now;

    const validRequestedStart =
      !Number.isNaN(
        requestedStartAt.getTime(),
      );

    const serviceMatches = (
      raw: unknown,
    ) => {
      if (!Array.isArray(raw) || raw.length === 0) {
        return true;
      }

      return raw.includes(
        input.serviceType,
      );
    };

    const dateMatches = (rule: {
      startsAt: Date | null;
      endsAt: Date | null;
    }) => {
      if (
        rule.startsAt &&
        requestedStartAt < rule.startsAt
      ) {
        return false;
      }

      if (
        rule.endsAt &&
        requestedStartAt > rule.endsAt
      ) {
        return false;
      }

      return true;
    };

    const weekdayMatches = (
      raw: unknown,
    ) => {
      if (!Array.isArray(raw) || raw.length === 0) {
        return true;
      }

      return raw.includes(
        requestedStartAt.getDay(),
      );
    };

    const activityDiscountRule =
      discounts
        .filter(
          (rule) =>
            rule.appliesToActivitySubtotal &&
            rule.minimumActivities != null &&
            selectedActivities.length >=
              rule.minimumActivities &&
            serviceMatches(rule.serviceTypes) &&
            dateMatches(rule) &&
            weekdayMatches(rule.weekdays),
        )
        .sort(
          (a, b) =>
            (b.minimumActivities ?? 0) -
              (a.minimumActivities ?? 0) ||
            b.priority - a.priority,
        )[0] ?? null;

    let activityDiscountAmount = 0;

    if (activityDiscountRule) {
      const value =
        amountOf(
          activityDiscountRule.value,
        );

      activityDiscountAmount =
        activityDiscountRule.discountType ===
        'PERCENT'
          ? Math.round(
              activitySubtotal *
                (value / 100),
            )
          : Math.round(value);

      activityDiscountAmount =
        Math.min(
          activitySubtotal,
          Math.max(
            0,
            activityDiscountAmount,
          ),
        );
    }

    const discountedActivitySubtotal =
      Math.max(
        0,
        activitySubtotal -
          activityDiscountAmount,
      );

    let recipientAdjustmentAmount = 0;

    const additionalRecipients =
      Math.max(
        0,
        recipientCount - 1,
      );

    if (
      additionalRecipients > 0 &&
      servicePolicy
    ) {
      const value =
        amountOf(
          servicePolicy.additionalRecipientValue,
        );

      if (
        servicePolicy.additionalRecipientMode ===
        'FIXED'
      ) {
        recipientAdjustmentAmount =
          Math.round(
            value *
              additionalRecipients,
          );
      }

      if (
        servicePolicy.additionalRecipientMode ===
        'PERCENT'
      ) {
        recipientAdjustmentAmount =
          Math.round(
            (
              durationAmount +
              discountedActivitySubtotal
            ) *
              (value / 100) *
              additionalRecipients,
          );
      }
    }

    const scheduleFactors =
      factors.filter(
        (factor) =>
          factor.factorType ===
          'SCHEDULE',
      );

    const hour =
      validRequestedStart
        ? requestedStartAt.getHours()
        : 12;

    const weekday =
      validRequestedStart
        ? requestedStartAt.getDay()
        : 1;

    const scheduleAdjustments =
      scheduleFactors
        .filter((factor) => {
          const code =
            factor.code.toUpperCase();

          if (
            code.includes('URGENT') ||
            code.includes('SOON')
          ) {
            return (
              input.bookingMode ===
                BookingMode.NOW ||
              input.bookingMode ===
                BookingMode.SOON
            );
          }

          if (code.includes('NIGHT')) {
            return hour >= 20 || hour < 6;
          }

          if (
            code.includes('WEEKEND')
          ) {
            return weekday === 0 || weekday === 6;
          }

          /*
           * Public-holiday rules need a holiday calendar source.
           * Seeded holiday factors are disabled until that source exists.
           */
          if (
            code.includes('HOLIDAY')
          ) {
            return false;
          }

          return false;
        })
        .map((factor) => {
          const configured =
            amountOf(factor.amount);

          const careBase =
            durationAmount +
            discountedActivitySubtotal +
            recipientAdjustmentAmount;

          const amount =
            factor.pricingMethod ===
            'PERCENT'
              ? Math.round(
                  careBase *
                    (configured / 100),
                )
              : factor.pricingMethod ===
                'FIXED'
                ? Math.round(configured)
                : 0;

          return {
            code: factor.code,
            name:
              factor.displayName,
            pricingMethod:
              factor.pricingMethod,
            configuredAmount:
              configured,
            amount:
              Math.max(0, amount),
          };
        });

    const scheduleAdjustmentAmount =
      scheduleAdjustments.reduce(
        (total, row) =>
          total + row.amount,
        0,
      );

    const careBeforeGeneralDiscount =
      durationAmount +
      discountedActivitySubtotal +
      recipientAdjustmentAmount +
      scheduleAdjustmentAmount;

    const eligibleGeneralDiscounts =
      discounts.filter(
        (rule) =>
          !rule.appliesToActivitySubtotal &&
          !rule.firstBookingOnly &&
          serviceMatches(rule.serviceTypes) &&
          dateMatches(rule) &&
          weekdayMatches(rule.weekdays),
      );

    const primaryGeneral =
      eligibleGeneralDiscounts.find(
        (rule) => !rule.stackable,
      );

    const stackableGeneral =
      eligibleGeneralDiscounts.filter(
        (rule) => rule.stackable,
      );

    const selectedGeneralRules = [
      ...(primaryGeneral
        ? [primaryGeneral]
        : []),
      ...stackableGeneral,
    ];

    const generalDiscountRows =
      selectedGeneralRules.map(
        (rule) => {
          const value =
            amountOf(rule.value);

          const amount =
            rule.discountType ===
            'PERCENT'
              ? Math.round(
                  careBeforeGeneralDiscount *
                    (value / 100),
                )
              : Math.round(value);

          return {
            id: rule.id,
            name: rule.name,
            discountType:
              rule.discountType,
            value,
            amount:
              Math.max(
                0,
                amount,
              ),
          };
        },
      );

    let generalDiscountAmount =
      generalDiscountRows.reduce(
        (total, row) =>
          total + row.amount,
        0,
      );

    const maxCombinedPercent =
      Number(
        policy.maximumCombinedDiscountPercent ??
          100,
      );

    if (
      Number.isFinite(maxCombinedPercent) &&
      maxCombinedPercent >= 0
    ) {
      const maxDiscountAmount =
        Math.round(
          careBeforeGeneralDiscount *
            (maxCombinedPercent / 100),
        );

      generalDiscountAmount =
        Math.min(
          generalDiscountAmount,
          maxDiscountAmount,
        );
    }

    generalDiscountAmount =
      Math.min(
        careBeforeGeneralDiscount,
        Math.max(
          0,
          generalDiscountAmount,
        ),
      );

    const finalAmount =
      Math.max(
        0,
        careBeforeGeneralDiscount -
          generalDiscountAmount,
      );

    const adjustmentsAmount =
      finalAmount -
      durationAmount;

    return {
      pricingPolicyId:
        policy.id,
      policyVersion:
        policy.version,
      calculationType:
        PriceCalculationType.HOURLY,
      currency:
        policy.currency,
      durationMinutes,
      billableMinutes,
      appliedHourlyRate:
        policy.standardHourlyRate,
      baseAmount:
        durationAmount,
      adjustmentsAmount,
      finalAmount,
      calculationDetails: {
        model:
          'BOOKING_PRICING_V2',
        policyVersion:
          policy.version,
        serviceType:
          input.serviceType,
        requestedDurationMinutes:
          durationMinutes,
        billableMinutes,
        freeMinutes,
        ninthHourFreeApplied,
        hourlyRate:
          policy.standardHourlyRate,
        durationAmount,
        activities: {
          count:
            selectedActivities.length,
          items:
            selectedActivities,
          subtotal:
            activitySubtotal,
          discount:
            activityDiscountRule
              ? {
                  id:
                    activityDiscountRule.id,
                  name:
                    activityDiscountRule.name,
                  minimumActivities:
                    activityDiscountRule.minimumActivities,
                  discountType:
                    activityDiscountRule.discountType,
                  value:
                    amountOf(
                      activityDiscountRule.value,
                    ),
                  amount:
                    activityDiscountAmount,
                }
              : null,
          discountedSubtotal:
            discountedActivitySubtotal,
        },
        recipients: {
          count:
            recipientCount,
          additionalCount:
            additionalRecipients,
          pricingMode:
            servicePolicy?.additionalRecipientMode ??
            'NONE',
          configuredValue:
            amountOf(
              servicePolicy?.additionalRecipientValue,
            ),
          amount:
            recipientAdjustmentAmount,
        },
        schedule: {
          adjustments:
            scheduleAdjustments,
          amount:
            scheduleAdjustmentAmount,
        },
        generalDiscounts: {
          items:
            generalDiscountRows,
          amount:
            generalDiscountAmount,
          maximumCombinedDiscountPercent:
            maxCombinedPercent,
        },
        careSubtotalBeforeDiscounts:
          careBeforeGeneralDiscount,
        careAmount:
          finalAmount,
        clientTransportAmount:
          0,
        transportPending:
          true,
        clientTotal:
          finalAmount,
      } as Prisma.InputJsonValue,
    };
  }

  async createSnapshotFromQuote(
    tx:
      Prisma.TransactionClient,

    quote:
      HourlyBookingQuote,

    transport:
      | number
      | {
          clientTransportAmount:
            number;

          caretakeTransportSubsidy:
            number;

          caretakerTransportAllowance:
            number;

          distanceMeters:
            number;

          distanceBand:
            string;

          pricingPolicyVersion?:
            number;
        } = 0,
  ) {
    const legacy =
      typeof transport ===
      'number';

    const clientTransportAmount =
      legacy
        ? transport
        : transport.clientTransportAmount;

    const caretakeTransportSubsidy =
      legacy
        ? 0
        : transport.caretakeTransportSubsidy;

    const caretakerTransportAllowance =
      legacy
        ? clientTransportAmount
        : transport.caretakerTransportAllowance;

    for (
      const [label, amount]
      of [
        [
          'Client transport amount',
          clientTransportAmount,
        ],
        [
          'Caretake transport subsidy',
          caretakeTransportSubsidy,
        ],
        [
          'Caretaker transport allowance',
          caretakerTransportAllowance,
        ],
      ] as const
    ) {
      if (
        !Number.isInteger(
          amount,
        ) ||
        amount < 0
      ) {
        throw new BadRequestException(
          `${label} must be a non-negative whole number`,
        );
      }
    }

    if (
      caretakerTransportAllowance !==
      clientTransportAmount +
        caretakeTransportSubsidy
    ) {
      throw new BadRequestException({
        code:
          'INVALID_TRANSPORT_ALLOWANCE',

        message:
          'We could not calculate the transport allowance. Please retry the search.',
      });
    }

    const finalAmount =
      quote.finalAmount +
      clientTransportAmount;

    return tx.pricingSnapshot.create({
      data: {
        pricingPolicyId:
          quote.pricingPolicyId,

        calculationType:
          quote.calculationType,

        currency:
          quote.currency,

        baseAmount:
          quote.baseAmount,

        adjustmentsAmount:
          quote.adjustmentsAmount,

        /*
         * Existing DB column remains the amount
         * charged to the Client for transport.
         */
        transportAmount:
          clientTransportAmount,

        finalAmount,

        durationMinutes:
          quote.durationMinutes,

        appliedHourlyRate:
          quote.appliedHourlyRate,

        calculationDetails: {
          ...(
            quote.calculationDetails as
              Record<string, unknown>
          ),

          careAmount:
            quote.finalAmount,

          clientTransportAmount,

          caretakeTransportSubsidy,

          subsidyAmount:
            caretakeTransportSubsidy,

          caretakerTransportAllowance,

          clientTotalAmount:
            finalAmount,

          clientTotal:
            finalAmount,

          transportAmount:
            clientTransportAmount,

          estimatedTotalAmount:
            finalAmount,

          subsidyCommissionable:
            false,

          ...(legacy
            ? {
                transportModel:
                  'LEGACY',
              }
            : {
                transportModel:
                  'DISTANCE_ALLOWANCE_V1',

                distanceMeters:
                  Math.round(
                    transport.distanceMeters,
                  ),

                distanceBand:
                  transport.distanceBand,

                matchingPolicyVersion:
                  transport.pricingPolicyVersion ??
                  quote.policyVersion,
              }),
        } as Prisma.InputJsonValue,
      },
    });
  }

  async createDraftPolicy(
    actorId:
      string,

    dto:
      CreatePricingPolicyDto,

    context:
      AuditContext,
  ) {
    const active =
  await this.prisma.pricingPolicy.findFirst({
    where: {
      status:
        PricingPolicyStatus.ACTIVE,
    },
    orderBy: {
      version:
        'desc',
    },
  });

const values =
  this.buildPricingValues(
    active,
    dto,
  );

    this.validatePricingValues(
      values,
    );

    return this.prisma.$transaction(
      async (tx) => {
        const actor =
          await tx.user.findUnique({
            where: {
              id:
                actorId,
            },

            select: {
              role:
                true,
            },
          });

        if (
          !actor ||
          (
            actor.role !==
              Role.ADMIN &&
            actor.role !==
              Role.SUPER_ADMIN
          )
        ) {
          throw new BadRequestException(
            'Only an Admin or Super Admin may create pricing policies',
          );
        }

        const latest =
          await tx.pricingPolicy.findFirst({
            orderBy: {
              version:
                'desc',
            },

            select: {
              version:
                true,
            },
          });

        const nextVersion =
          (
            latest?.version ??
            0
          ) + 1;

        const draft =
          await tx.pricingPolicy.create({
            data: {
              version:
                nextVersion,

              status:
                PricingPolicyStatus.DRAFT,

              currency:
                values.currency,

              standardHourlyRate:
                values.standardHourlyRate,

              minimumBookingMinutes:
                values.minimumBookingMinutes,

              shortSessionRules:
  active?.shortSessionRules == null
    ? undefined
    : active.shortSessionRules as
        Prisma.InputJsonValue,

              transportPricingRules:
                values.transportPricingRules ===
                null
                  ? undefined
                  : values.transportPricingRules,

              financeSettlementRules:
                values.financeSettlementRules ===
                null
                  ? undefined
                  : values.financeSettlementRules,

              threeDayWeeklyRate:
                values.threeDayWeeklyRate,

              fiveDayWeeklyRate:
                values.fiveDayWeeklyRate,

              contractMinimumDailyMinutes:
                values.contractMinimumDailyMinutes,

              contractPricingRules:
                values.contractPricingRules ===
                null
                  ? undefined
                  : values.contractPricingRules,

              normalPaidDailyMinutes:
                values.normalPaidDailyMinutes,

              freeDailyThresholdMinutes:
                values.freeDailyThresholdMinutes,

              contractOvertimeHourlyRate:
                values.contractOvertimeHourlyRate,

              commissionPercent:
                values.commissionPercent,

              effectiveFrom:
                values.effectiveFrom,

              effectiveUntil:
                values.effectiveUntil,

              notes:
                values.notes,

              createdById:
                actorId,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId,

            actorRole:
              actor.role,

            action:
              'PRICING_POLICY_DRAFT_CREATED',

            entityType:
              'PricingPolicy',

            entityId:
              draft.id,

            ipAddress:
              context.ipAddress,

            userAgent:
              context.userAgent,

            afterValues: {
              version:
                draft.version,

              status:
                draft.status,

              currency:
                draft.currency,

              standardHourlyRate:
                draft.standardHourlyRate,

              minimumBookingMinutes:
                draft.minimumBookingMinutes,

              transportPricingRules:
                draft.transportPricingRules ===
                null
                  ? null
                  : draft.transportPricingRules,

              financeSettlementRules:
                draft.financeSettlementRules ===
                null
                  ? null
                  : draft.financeSettlementRules,

              threeDayWeeklyRate:
                draft.threeDayWeeklyRate,

              fiveDayWeeklyRate:
                draft.fiveDayWeeklyRate,

              contractMinimumDailyMinutes:
                draft.contractMinimumDailyMinutes,

              contractPricingRules:
                draft.contractPricingRules ===
                null
                  ? null
                  : draft.contractPricingRules,

              normalPaidDailyMinutes:
                draft.normalPaidDailyMinutes,

              freeDailyThresholdMinutes:
                draft.freeDailyThresholdMinutes,

              contractOvertimeHourlyRate:
                draft.contractOvertimeHourlyRate,

              commissionPercent:
                draft.commissionPercent
                  ?.toString() ??
                null,

              effectiveFrom:
                draft.effectiveFrom
                  ?.toISOString() ??
                null,

              effectiveUntil:
                draft.effectiveUntil
                  ?.toISOString() ??
                null,

              notes:
                draft.notes,
            },
          },
        });

        return draft;
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel
            .Serializable,
      },
    );
  }

  async activatePolicy(
    actorId:
      string,

    policyId:
      string,

    context:
      AuditContext,
  ) {
    const policy =
      await this.prisma.pricingPolicy.findUnique({
        where: {
          id:
            policyId,
        },
      });

    if (!policy) {
      throw new NotFoundException(
        'Pricing policy not found',
      );
    }

    if (
      policy.status !==
      PricingPolicyStatus.DRAFT
    ) {
      throw new BadRequestException(
        'Only a DRAFT pricing policy may be activated',
      );
    }

    const now =
      new Date();

    if (
      policy.effectiveFrom &&
      policy.effectiveFrom >
        now
    ) {
      throw new BadRequestException(
        'Future pricing activation is not supported in MVP1. Activate the policy when its effective time is reached.',
      );
    }

    if (
      policy.effectiveUntil &&
      policy.effectiveUntil <=
        now
    ) {
      throw new BadRequestException(
        'Pricing policy effectiveUntil must be in the future',
      );
    }

    this.validatePricingValues({
      currency:
        policy.currency,

      standardHourlyRate:
        policy.standardHourlyRate,

      minimumBookingMinutes:
        policy.minimumBookingMinutes,

      threeDayWeeklyRate:
        policy.threeDayWeeklyRate,

      fiveDayWeeklyRate:
        policy.fiveDayWeeklyRate,

      contractMinimumDailyMinutes:
        policy.contractMinimumDailyMinutes,

      normalPaidDailyMinutes:
        policy.normalPaidDailyMinutes,

      freeDailyThresholdMinutes:
        policy.freeDailyThresholdMinutes,

      contractOvertimeHourlyRate:
        policy.contractOvertimeHourlyRate,

      contractPricingRules:
        policy.contractPricingRules ===
        null
          ? null
          : policy.contractPricingRules as
              Prisma.InputJsonValue,

      commissionPercent:
        policy.commissionPercent,

      effectiveFrom:
        policy.effectiveFrom,

      effectiveUntil:
        policy.effectiveUntil,

      notes:
        policy.notes,

      transportPricingRules:
        policy.transportPricingRules ===
        null
          ? null
          : policy.transportPricingRules as
              Prisma.InputJsonValue,

      financeSettlementRules:
        policy.financeSettlementRules ===
        null
          ? null
          : policy.financeSettlementRules as
              Prisma.InputJsonValue,
    });

    return this.prisma.$transaction(
      async (tx) => {
        const actor =
          await tx.user.findUnique({
            where: {
              id:
                actorId,
            },

            select: {
              role:
                true,
            },
          });

        if (
          !actor ||
          (
            actor.role !==
              Role.ADMIN &&
            actor.role !==
              Role.SUPER_ADMIN
          )
        ) {
          throw new BadRequestException(
            'Only an Admin or Super Admin may activate pricing policies',
          );
        }

        const freshPolicy =
          await tx.pricingPolicy.findUnique({
            where: {
              id:
                policyId,
            },
          });

        if (
          !freshPolicy ||
          freshPolicy.status !==
            PricingPolicyStatus.DRAFT
        ) {
          throw new BadRequestException(
            'Pricing policy is no longer available for activation',
          );
        }

        /*
         * Validate the fresh row again inside the same
         * activation transaction.
         */
        this.validatePricingValues({
          currency:
            freshPolicy.currency,

          standardHourlyRate:
            freshPolicy.standardHourlyRate,

          minimumBookingMinutes:
            freshPolicy.minimumBookingMinutes,

          threeDayWeeklyRate:
            freshPolicy.threeDayWeeklyRate,

          fiveDayWeeklyRate:
            freshPolicy.fiveDayWeeklyRate,

          contractMinimumDailyMinutes:
            freshPolicy.contractMinimumDailyMinutes,

          normalPaidDailyMinutes:
            freshPolicy.normalPaidDailyMinutes,

          freeDailyThresholdMinutes:
            freshPolicy.freeDailyThresholdMinutes,

          contractOvertimeHourlyRate:
            freshPolicy.contractOvertimeHourlyRate,

          contractPricingRules:
            freshPolicy.contractPricingRules ===
            null
              ? null
              : freshPolicy.contractPricingRules as
                  Prisma.InputJsonValue,

          commissionPercent:
            freshPolicy.commissionPercent,

          effectiveFrom:
            freshPolicy.effectiveFrom,

          effectiveUntil:
            freshPolicy.effectiveUntil,

          notes:
            freshPolicy.notes,

          transportPricingRules:
            freshPolicy.transportPricingRules ===
            null
              ? null
              : freshPolicy.transportPricingRules as
                  Prisma.InputJsonValue,

          financeSettlementRules:
            freshPolicy.financeSettlementRules ===
            null
              ? null
              : freshPolicy.financeSettlementRules as
                  Prisma.InputJsonValue,
        });

        const previousActive =
          await tx.pricingPolicy.findFirst({
            where: {
              status:
                PricingPolicyStatus.ACTIVE,
            },

            orderBy: {
              version:
                'desc',
            },
          });

        await tx.pricingPolicy.updateMany({
          where: {
            status:
              PricingPolicyStatus.ACTIVE,
          },

          data: {
            status:
              PricingPolicyStatus.RETIRED,

            effectiveUntil:
              now,
          },
        });

        const activated =
          await tx.pricingPolicy.update({
            where: {
              id:
                policyId,
            },

            data: {
              status:
                PricingPolicyStatus.ACTIVE,

              effectiveFrom:
                freshPolicy.effectiveFrom ??
                now,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId,

            actorRole:
              actor.role,

            action:
              'PRICING_POLICY_ACTIVATED',

            entityType:
              'PricingPolicy',

            entityId:
              activated.id,

            ipAddress:
              context.ipAddress,

            userAgent:
              context.userAgent,

            beforeValues: {
              policyId:
                freshPolicy.id,

              version:
                freshPolicy.version,

              status:
                freshPolicy.status,

              previousActivePolicyId:
                previousActive?.id ??
                null,

              previousActiveVersion:
                previousActive?.version ??
                null,
            },

            afterValues: {
              policyId:
                activated.id,

              version:
                activated.version,

              status:
                activated.status,

              effectiveFrom:
                activated.effectiveFrom
                  ?.toISOString() ??
                null,

              effectiveUntil:
                activated.effectiveUntil
                  ?.toISOString() ??
                null,

              commissionPercent:
                activated.commissionPercent
                  ?.toString() ??
                null,

              contractPricingRules:
                activated.contractPricingRules ===
                null
                  ? null
                  : activated.contractPricingRules,
            },
          },
        });

        return activated;
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel
            .Serializable,
      },
    );
  }

  async createInitialPolicy(
    createdById:
      string,
  ) {
    const existing =
      await this.prisma.pricingPolicy.findFirst({
        orderBy: {
          version:
            'desc',
        },
      });

    if (existing) {
      throw new BadRequestException(
        'A pricing policy already exists',
      );
    }

    return this.prisma.pricingPolicy.create({
      data: {
        version:
          1,

        status:
          PricingPolicyStatus.ACTIVE,

        currency:
          'UGX',

        standardHourlyRate:
          7000,

        minimumBookingMinutes:
          60,

        threeDayWeeklyRate:
          110000,

        fiveDayWeeklyRate:
          150000,

        contractMinimumDailyMinutes:
          240,

        /*
         * All original MVP1 contract offerings are enabled
         * for a fresh installation.
         */
        contractPricingRules:
          DEFAULT_CONTRACT_PRICING_RULES as unknown as
            Prisma.InputJsonValue,

        normalPaidDailyMinutes:
          480,

        freeDailyThresholdMinutes:
          540,

        createdById,

        effectiveFrom:
          new Date(),

        notes:
          'Initial Caretake V2 pricing policy',
      },
    });
  }

  private buildPricingValues(
    active: {
      currency:
        string;

      standardHourlyRate:
        number;

      minimumBookingMinutes:
        number;

      threeDayWeeklyRate:
        number;

      fiveDayWeeklyRate:
        number;

      contractMinimumDailyMinutes:
        number;

      contractPricingRules:
        Prisma.JsonValue | null;

      normalPaidDailyMinutes:
        number;

      freeDailyThresholdMinutes:
        number;

      contractOvertimeHourlyRate:
        number | null;

      commissionPercent:
        Prisma.Decimal | null;

      transportPricingRules:
        Prisma.JsonValue | null;

      financeSettlementRules:
        Prisma.JsonValue | null;
      } | null,

    dto:
      CreatePricingPolicyDto,
  ): ValidatedPricingValues {
    const effectiveFrom =
      dto.effectiveFrom
        ? new Date(
            dto.effectiveFrom,
          )
        : null;

    const effectiveUntil =
      dto.effectiveUntil
        ? new Date(
            dto.effectiveUntil,
          )
        : null;

    return {
  currency:
    dto.currency
      ?.trim()
      .toUpperCase() ||
    active?.currency ||
    'UGX',

  standardHourlyRate:
    dto.standardHourlyRate ??
    active?.standardHourlyRate ??
    7000,

  minimumBookingMinutes:
    dto.minimumBookingMinutes ??
    active?.minimumBookingMinutes ??
    60,

  threeDayWeeklyRate:
    dto.threeDayWeeklyRate ??
    active?.threeDayWeeklyRate ??
    110000,

  fiveDayWeeklyRate:
    dto.fiveDayWeeklyRate ??
    active?.fiveDayWeeklyRate ??
    150000,

  contractMinimumDailyMinutes:
    dto.contractMinimumDailyMinutes ??
    active?.contractMinimumDailyMinutes ??
    240,

      contractPricingRules:
        dto.contractPricingRules ===
        undefined
          ? active?.contractPricingRules ===
            null
            ? null
            : active?.contractPricingRules as
                Prisma.InputJsonValue
          : dto.contractPricingRules as unknown as
              Prisma.InputJsonValue,

      normalPaidDailyMinutes:
  dto.normalPaidDailyMinutes ??
  active?.normalPaidDailyMinutes ??
  480,

freeDailyThresholdMinutes:
  dto.freeDailyThresholdMinutes ??
  active?.freeDailyThresholdMinutes ??
  540,

contractOvertimeHourlyRate:
  dto.contractOvertimeHourlyRate ??
  active?.contractOvertimeHourlyRate ??
  null,

      commissionPercent:
  dto.commissionPercent ===
  undefined
    ? active?.commissionPercent ?? null
    : new Prisma.Decimal(
        dto.commissionPercent,
      ),

      effectiveFrom,

      effectiveUntil,

      notes:
        dto.notes
          ?.trim() ||
        null,

      transportPricingRules:
  dto.transportPricingRules ===
  undefined
    ? active?.transportPricingRules == null
      ? null
      : active.transportPricingRules as
          Prisma.InputJsonValue
    : dto.transportPricingRules as unknown as
        Prisma.InputJsonValue,

      financeSettlementRules:
  dto.financeSettlementRules ===
  undefined
    ? active?.financeSettlementRules == null
      ? null
      : active.financeSettlementRules as
          Prisma.InputJsonValue
    : dto.financeSettlementRules as unknown as
        Prisma.InputJsonValue,
    };
  }

  private validatePricingValues(
    values:
      ValidatedPricingValues,
  ) {
    if (
      !values.currency ||
      values.currency.length !==
        3
    ) {
      throw new BadRequestException(
        'Currency must be a 3-letter code',
      );
    }

    if (
      values.standardHourlyRate <=
      0
    ) {
      throw new BadRequestException(
        'Standard hourly rate must be greater than zero',
      );
    }

    if (
      values.minimumBookingMinutes <=
      0
    ) {
      throw new BadRequestException(
        'Minimum booking duration must be greater than zero',
      );
    }

    if (
      values.threeDayWeeklyRate <=
        0 ||
      values.fiveDayWeeklyRate <=
        0
    ) {
      throw new BadRequestException(
        'Contract weekly rates must be greater than zero',
      );
    }

    if (
      values.contractMinimumDailyMinutes <=
      0
    ) {
      throw new BadRequestException(
        'Contract minimum daily minutes must be greater than zero',
      );
    }

    if (
      values.normalPaidDailyMinutes <
      values.contractMinimumDailyMinutes
    ) {
      throw new BadRequestException(
        'Normal paid daily minutes cannot be below the contract minimum daily minutes',
      );
    }

    if (
      values.freeDailyThresholdMinutes <
      values.normalPaidDailyMinutes
    ) {
      throw new BadRequestException(
        'Free daily threshold cannot be below normal paid daily minutes',
      );
    }

    if (
      values.contractOvertimeHourlyRate !==
        null &&
      values.contractOvertimeHourlyRate <=
        0
    ) {
      throw new BadRequestException(
        'Contract overtime hourly rate must be greater than zero when configured',
      );
    }

    if (
      values.commissionPercent !==
      null
    ) {
      const commission =
        values.commissionPercent.toNumber();

      if (
        commission < 0 ||
        commission > 100
      ) {
        throw new BadRequestException(
          'Commission percentage must be between 0 and 100',
        );
      }
    }

    /*
     * Validate both policy-owned JSON structures before
     * a draft is persisted or activated.
     */
    parseDistanceAllowanceRules(
      values.transportPricingRules,
    );

    parseContractPricingRules(
      values.contractPricingRules,
    );

    if (
      values.effectiveFrom &&
      values.effectiveUntil &&
      values.effectiveUntil <=
        values.effectiveFrom
    ) {
      throw new BadRequestException(
        'effectiveUntil must be later than effectiveFrom',
      );
    }
  }

  async getActiveContractOptions() {
  const policy = await this.prisma.pricingPolicy.findFirst({
    where: {
      status: 'ACTIVE',
    },
    orderBy: {
      effectiveFrom: 'desc',
    },
    select: {
      id: true,
      version: true,
      currency: true,

      threeDayWeeklyRate: true,
      fiveDayWeeklyRate: true,

      contractMinimumDailyMinutes: true,
      normalPaidDailyMinutes: true,
      freeDailyThresholdMinutes: true,
      contractOvertimeHourlyRate: true,

      contractPricingRules: true,
    },
  });

  if (!policy) {
    throw new NotFoundException({
      code: 'ACTIVE_PRICING_POLICY_NOT_FOUND',
      message:
        'Contract pricing is temporarily unavailable.',
    });
  }

  const rules =
    parseContractPricingRules(
      policy.contractPricingRules,
    );

  if (!rules) {
    throw new BadRequestException({
      code: 'CONTRACT_PRICING_NOT_CONFIGURED',
      message:
        'Contract booking is temporarily unavailable.',
    });
  }

  const durations = [
    {
      code: 'ONE_MONTH',
      label: '1 month',
      months: 1,
      enabled:
        rules.durations.ONE_MONTH,
    },
    {
      code: 'TWO_MONTHS',
      label: '2 months',
      months: 2,
      enabled:
        rules.durations.TWO_MONTHS,
    },
    {
      code: 'THREE_MONTHS',
      label: '3 months',
      months: 3,
      enabled:
        rules.durations.THREE_MONTHS,
    },
  ].filter(
    (item) => item.enabled,
  );

  const frequencies = [
    {
      code: 'THREE_DAYS_WEEK',
      label: '3 days / week',
      daysPerWeek: 3,
      weeklyRate:
        policy.threeDayWeeklyRate,
      enabled:
        rules.frequencies
          .THREE_DAYS_WEEK,
    },
    {
      code: 'FIVE_DAYS_WEEK',
      label: '5 days / week',
      daysPerWeek: 5,
      weeklyRate:
        policy.fiveDayWeeklyRate,
      enabled:
        rules.frequencies
          .FIVE_DAYS_WEEK,
    },
  ].filter(
    (item) => item.enabled,
  );

  return {
    pricingPolicyVersion:
      policy.version,

    currency:
      policy.currency,

    durations:
      durations.map(
        ({
          enabled: _enabled,
          ...item
        }) => item,
      ),

    frequencies:
      frequencies.map(
        ({
          enabled: _enabled,
          ...item
        }) => item,
      ),

    dailyCare: {
      minimumMinutes:
        policy.contractMinimumDailyMinutes,

      normalPaidMinutes:
        policy.normalPaidDailyMinutes,

      freeThresholdMinutes:
        policy.freeDailyThresholdMinutes,

      maximumMinutes: 9 * 60,

      overtimeHourlyRate:
        policy.contractOvertimeHourlyRate,
    },
  };
}

async getContractPriceQuote(input: {
  frequency: 'THREE_DAYS_WEEK' | 'FIVE_DAYS_WEEK';
  startDate: string;
  endDate: string;
  scheduleDays: Array<{
    dayOfWeek: string;
    startTime: string;
    endTime: string;
  }>;
}) {
  const policy =
    await this.getActivePolicy();

  const rules =
    parseContractPricingRules(
      policy.contractPricingRules,
    );

  const requiredDays =
    input.frequency ===
    'THREE_DAYS_WEEK'
      ? 3
      : 5;

  const frequencyEnabled =
    input.frequency ===
    'THREE_DAYS_WEEK'
      ? rules.frequencies
          .THREE_DAYS_WEEK
      : rules.frequencies
          .FIVE_DAYS_WEEK;

  if (!frequencyEnabled) {
    throw new BadRequestException({
      code:
        'CONTRACT_PRICING_NOT_AVAILABLE',
      message:
        'Contract pricing is not available for this weekly schedule.',
    });
  }

  if (
    input.scheduleDays.length !==
    requiredDays
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_SCHEDULE_DAY_COUNT_INVALID',
      message:
        `Choose exactly ${requiredDays} care days.`,
    });
  }

  const uniqueDays =
    new Set(
      input.scheduleDays.map(
        day =>
          day.dayOfWeek,
      ),
    );

  if (
    uniqueDays.size !==
    requiredDays
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_SCHEDULE_DAY_COUNT_INVALID',
      message:
        `Choose exactly ${requiredDays} different care days.`,
    });
  }

  for (
    const day of
      input.scheduleDays
  ) {
    const [
      startHour,
      startMinute,
    ] =
      day.startTime
        .split(':')
        .map(Number);

    const [
      endHour,
      endMinute,
    ] =
      day.endTime
        .split(':')
        .map(Number);

    const startMinutes =
      startHour * 60 +
      startMinute;

    const endMinutes =
      endHour * 60 +
      endMinute;

    const durationMinutes =
      endMinutes -
      startMinutes;

    if (
      durationMinutes <= 0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DAILY_TIME_INVALID',
        message:
          'Each care day must end after it starts.',
      });
    }

    if (
      durationMinutes >
      9 * 60
    ) {
      throw new BadRequestException({
        code:
          'DURATION_OUT_OF_RANGE',
        message:
          'Each contract care day can be no longer than 9 hours in MVP1.',
      });
    }

    if (
      durationMinutes <
      policy.contractMinimumDailyMinutes
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DAILY_DURATION_TOO_SHORT',
        message:
          `Contract care requires at least ${policy.contractMinimumDailyMinutes} minutes per service day.`,
      });
    }
  }

  const startDate =
    this.parseContractQuoteDate(
      input.startDate,
    );

  const endDate =
    this.parseContractQuoteDate(
      input.endDate,
    );

  if (
    endDate <
    startDate
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_DATE_RANGE_INVALID',
      message:
        'Contract end date must be after the start date.',
    });
  }

  const selectedWeekdays =
    new Set(
      input.scheduleDays.map(
        day =>
          this.contractQuoteWeekday(
            day.dayOfWeek,
          ),
      ),
    );

  let serviceDateCount =
    0;

  const cursor =
    new Date(startDate);

  while (
    cursor.getTime() <=
    endDate.getTime()
  ) {
    if (
      selectedWeekdays.has(
        cursor.getUTCDay(),
      )
    ) {
      serviceDateCount +=
        1;
    }

    cursor.setUTCDate(
      cursor.getUTCDate() +
        1,
    );
  }

  if (
    serviceDateCount ===
    0
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_SCHEDULE_EMPTY',
      message:
        'The selected contract schedule does not produce any care dates.',
    });
  }

  const weeklyRate =
    input.frequency ===
    'THREE_DAYS_WEEK'
      ? policy.threeDayWeeklyRate
      : policy.fiveDayWeeklyRate;

  if (
    !weeklyRate ||
    weeklyRate <= 0
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_PRICING_NOT_AVAILABLE',
      message:
        'Contract pricing is not configured for this weekly schedule yet.',
    });
  }

  /*
   * IMPORTANT:
   * Keep this identical to ContractService.createClientRequest().
   */
  const finalAmount =
    Math.round(
      (
        weeklyRate *
        serviceDateCount
      ) /
        requiredDays,
    );

  return {
    pricingPolicyId:
      policy.id,

    pricingPolicyVersion:
      policy.version,

    currency:
      policy.currency,

    frequency:
      input.frequency,

    weeklyRate,

    serviceDateCount,

    requiredDays,

    finalAmount,
  };
}

private parseContractQuoteDate(
  value: string,
) {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})$/
      .exec(value);

  if (!match) {
    throw new BadRequestException({
      code:
        'CONTRACT_DATE_INVALID',
      message:
        'Choose a valid contract date.',
    });
  }

  const year =
    Number(match[1]);

  const month =
    Number(match[2]);

  const day =
    Number(match[3]);

  const result =
    new Date(
      Date.UTC(
        year,
        month - 1,
        day,
      ),
    );

  if (
    result.getUTCFullYear() !==
      year ||
    result.getUTCMonth() !==
      month - 1 ||
    result.getUTCDate() !==
      day
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_DATE_INVALID',
      message:
        'Choose a valid contract date.',
    });
  }

  return result;
}

private contractQuoteWeekday(
  value: string,
) {
  const weekdays:
    Record<string, number> = {
      SUNDAY: 0,
      MONDAY: 1,
      TUESDAY: 2,
      WEDNESDAY: 3,
      THURSDAY: 4,
      FRIDAY: 5,
      SATURDAY: 6,
    };

  const weekday =
    weekdays[value];

  if (
    weekday === undefined
  ) {
    throw new BadRequestException({
      code:
        'CONTRACT_DAY_INVALID',
      message:
        'Choose valid contract care days.',
    });
  }

  return weekday;
}
}