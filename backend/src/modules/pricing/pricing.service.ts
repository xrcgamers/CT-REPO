import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PriceCalculationType,
  PricingPolicyStatus,
  Prisma,
  Role,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  CreatePricingPolicyDto,
} from './dto/create-pricing-policy.dto';

export interface HourlyBookingQuote {
  pricingPolicyId: string;
  policyVersion: number;
  calculationType: PriceCalculationType;
  currency: string;
  durationMinutes: number;
  billableMinutes: number;
  appliedHourlyRate: number;
  baseAmount: number;
  adjustmentsAmount: number;
  finalAmount: number;
  calculationDetails: Prisma.InputJsonValue;
}

interface AuditContext {
  ipAddress?: string;
  userAgent?: string;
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
  contractOvertimeHourlyRate: number | null;
  commissionPercent:
    | Prisma.Decimal
    | null;
  effectiveFrom: Date | null;
  effectiveUntil: Date | null;
  notes: string | null;
  transportPricingRules:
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
          version: 'desc',
        },
      });

    if (!policy) {
      throw new NotFoundException(
        'No active pricing policy is configured',
      );
    }

    return policy;
  }

  async listPolicies() {
    return this.prisma.pricingPolicy.findMany({
      orderBy: {
        version: 'desc',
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
      throw new BadRequestException(
        'Duration must be a positive whole number of minutes',
      );
    }

    const policy =
      await this.getActivePolicy();

    if (
      durationMinutes <
      policy.minimumBookingMinutes
    ) {
      throw new BadRequestException(
        `Minimum booking duration is ${policy.minimumBookingMinutes} minutes`,
      );
    }

    const billableMinutes =
      Math.max(
        durationMinutes,
        policy.minimumBookingMinutes,
      );

    const baseAmount =
      Math.round(
        (
          policy.standardHourlyRate *
          billableMinutes
        ) /
          60,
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
        billableMinutes,
        minimumBookingMinutes:
          policy.minimumBookingMinutes,
        standardHourlyRate:
          policy.standardHourlyRate,
        shortSessionRulesApplied:
          false,
      },
    };
  }

  async createSnapshotFromQuote(
  tx: Prisma.TransactionClient,
  quote: HourlyBookingQuote,
  transportAmount = 0,
) {
  if (
    !Number.isInteger(transportAmount) ||
    transportAmount < 0
  ) {
    throw new BadRequestException(
      'Transport amount must be a non-negative whole number',
    );
  }

  const finalAmount =
    quote.finalAmount + transportAmount;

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

      transportAmount,

      finalAmount,

      durationMinutes:
        quote.durationMinutes,

      appliedHourlyRate:
        quote.appliedHourlyRate,

      calculationDetails: {
        ...(quote.calculationDetails as Record<
          string,
          unknown
        >),

        careAmount:
          quote.finalAmount,

        transportAmount,

        estimatedTotalAmount:
          finalAmount,
      } as Prisma.InputJsonValue,
    },
  });
}

  async createDraftPolicy(
    actorId: string,
    dto: CreatePricingPolicyDto,
    context: AuditContext,
  ) {
    const active =
      await this.getActivePolicy();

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
              id: actorId,
            },
            select: {
              role: true,
            },
          });

        if (
  !actor ||
  (
    actor.role !== Role.ADMIN &&
    actor.role !== Role.SUPER_ADMIN
  )
) {
  throw new BadRequestException(
    'Only an Admin or Super Admin may create pricing policies',
  );
}

        const latest =
          await tx.pricingPolicy.findFirst({
            orderBy: {
              version: 'desc',
            },
            select: {
              version: true,
            },
          });

        const nextVersion =
          (latest?.version ?? 0) + 1;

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
                active.shortSessionRules ===
                null
                  ? undefined
                  : active.shortSessionRules as
                      Prisma.InputJsonValue,

              transportPricingRules:
                values.transportPricingRules ===
                null
                  ? undefined
                  : values.transportPricingRules,

              threeDayWeeklyRate:
                values.threeDayWeeklyRate,

              fiveDayWeeklyRate:
                values.fiveDayWeeklyRate,

              contractMinimumDailyMinutes:
                values.contractMinimumDailyMinutes,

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
                draft.transportPricingRules === null
                  ? null
                  : draft.transportPricingRules,

              threeDayWeeklyRate:
                draft.threeDayWeeklyRate,

              fiveDayWeeklyRate:
                draft.fiveDayWeeklyRate,

              contractMinimumDailyMinutes:
                draft.contractMinimumDailyMinutes,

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
    actorId: string,
    policyId: string,
    context: AuditContext,
  ) {
    const policy =
      await this.prisma.pricingPolicy.findUnique({
        where: {
          id: policyId,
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
      policy.effectiveFrom > now
    ) {
      throw new BadRequestException(
        'Future pricing activation is not supported in MVP1. Activate the policy when its effective time is reached.',
      );
    }

    if (
      policy.effectiveUntil &&
      policy.effectiveUntil <= now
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

      commissionPercent:
        policy.commissionPercent,

      effectiveFrom:
        policy.effectiveFrom,

      effectiveUntil:
        policy.effectiveUntil,

      notes:
        policy.notes,

      transportPricingRules:
        policy.transportPricingRules === null
          ? null
          : policy.transportPricingRules as
              Prisma.InputJsonValue,
    });

    return this.prisma.$transaction(
      async (tx) => {
        const actor =
          await tx.user.findUnique({
            where: {
              id: actorId,
            },
            select: {
              role: true,
            },
          });

        if (
  !actor ||
  (
    actor.role !== Role.ADMIN &&
    actor.role !== Role.SUPER_ADMIN
  )
) {
  throw new BadRequestException(
    'Only an Admin or Super Admin may activate pricing policies',
  );
}

        const freshPolicy =
          await tx.pricingPolicy.findUnique({
            where: {
              id: policyId,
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

        const previousActive =
          await tx.pricingPolicy.findFirst({
            where: {
              status:
                PricingPolicyStatus.ACTIVE,
            },
            orderBy: {
              version: 'desc',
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
              id: policyId,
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
    createdById: string,
  ) {
    const existing =
      await this.prisma.pricingPolicy.findFirst({
        orderBy: {
          version: 'desc',
        },
      });

    if (existing) {
      throw new BadRequestException(
        'A pricing policy already exists',
      );
    }

    return this.prisma.pricingPolicy.create({
      data: {
        version: 1,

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

      commissionPercent:
        Prisma.Decimal | null;

      transportPricingRules:
        Prisma.JsonValue | null;
    },
    dto: CreatePricingPolicyDto,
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
        active.currency,

      standardHourlyRate:
        dto.standardHourlyRate ??
        active.standardHourlyRate,

      minimumBookingMinutes:
        dto.minimumBookingMinutes ??
        active.minimumBookingMinutes,

      threeDayWeeklyRate:
        dto.threeDayWeeklyRate ??
        active.threeDayWeeklyRate,

      fiveDayWeeklyRate:
        dto.fiveDayWeeklyRate ??
        active.fiveDayWeeklyRate,

      contractMinimumDailyMinutes:
        dto.contractMinimumDailyMinutes ??
        active.contractMinimumDailyMinutes,

      normalPaidDailyMinutes:
        dto.normalPaidDailyMinutes ??
        active.normalPaidDailyMinutes,

      freeDailyThresholdMinutes:
        dto.freeDailyThresholdMinutes ??
        active.freeDailyThresholdMinutes,

      contractOvertimeHourlyRate:
        dto.contractOvertimeHourlyRate ??
        active.contractOvertimeHourlyRate,

      commissionPercent:
        dto.commissionPercent ===
        undefined
          ? active.commissionPercent
          : new Prisma.Decimal(
              dto.commissionPercent,
            ),

      effectiveFrom,

      effectiveUntil,

      notes:
        dto.notes?.trim() ||
        null,

      transportPricingRules:
        dto.transportPricingRules === undefined
          ? active.transportPricingRules === null
            ? null
            : active.transportPricingRules as
                Prisma.InputJsonValue
          : dto.transportPricingRules as
              unknown as Prisma.InputJsonValue,
    };
  }

  private validatePricingValues(
    values: ValidatedPricingValues,
  ) {
    if (
      !values.currency ||
      values.currency.length !== 3
    ) {
      throw new BadRequestException(
        'Currency must be a 3-letter code',
      );
    }

    if (
      values.standardHourlyRate <= 0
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
      values.fiveDayWeeklyRate <= 0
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
}