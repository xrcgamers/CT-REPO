import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CommissionStatus,
  LedgerDirection,
  LedgerEntryType,
  NotificationType,
  PhysicalPaymentStatus,
  PricingPolicyStatus,
  Prisma,
  Role,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  ContractWeeklyBillingService,
} from './contract-weekly-billing.service';

@Injectable()
export class ContractFinanceService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly weeklyBilling:
      ContractWeeklyBillingService,
  ) {}

  async listBillingPeriods(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    const contract =
      await this.assertContractParticipant(
        userId,
        role,
        contractId,
      );

    await this.weeklyBilling.reconcileContract(
      contract.id,
    );

    const periods =
      await this.prisma.contractBillingPeriod.findMany({
        where: {
          contractId:
            contract.id,
        },

        include: {
          allocations: {
            orderBy: {
              segmentStartAt:
                'asc',
            },
          },
        },

        orderBy: {
          periodNumber:
            'asc',
        },
      });

    /*
     * Only clients need their CareTake payment transactions here.
     *
     * Caretakers are paid from ContractSessionPayout and should
     * not consume client checkout/payment records.
     */
    if (
      role !==
      Role.CLIENT
    ) {
      return {
        success:
          true,

        data:
          periods,
      };
    }

    const payments =
      await this.prisma.contractClientPayment.findMany({
        where: {
          contractId:
            contract.id,

          contractBillingPeriodId: {
            not:
              null,
          },
        },

        select: {
          id: true,
          publicCode: true,

          contractBillingPeriodId:
            true,

          currency:
            true,

          amount:
            true,

          provider:
            true,

          providerTransactionId:
            true,

          providerReference:
            true,

          status:
            true,

          checkoutUrl:
            true,

          initiatedAt:
            true,

          completedAt:
            true,

          failedAt:
            true,

          verifiedAt:
            true,

          createdAt:
            true,

          updatedAt:
            true,
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    const paymentsByPeriod =
      new Map<
        string,
        typeof payments
      >();

    for (
      const payment of
        payments
    ) {
      const periodId =
        payment.contractBillingPeriodId;

      if (!periodId) {
        continue;
      }

      const existing =
        paymentsByPeriod.get(
          periodId,
        ) ?? [];

      existing.push(
        payment,
      );

      paymentsByPeriod.set(
        periodId,
        existing,
      );
    }

    return {
      success:
        true,

      data:
        periods.map(
          period => ({
            ...period,

            clientPayments:
              paymentsByPeriod.get(
                period.id,
              ) ?? [],
          }),
        ),
    };
  }

  async listMyContractPayments(
    userId: string,
    role: Role,
  ) {
    if (
      role !==
      Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Caretaker contract earnings are tracked through session payouts, not client contract payment records',
      );
    }

    const rows =
      await this.prisma.contractClientPayment.findMany({
        where: {
          clientId:
            userId,
        },

        select: {
          id: true,
          publicCode: true,

          contractId:
            true,

          contractBillingPeriodId:
            true,

          overtimeChargeId:
            true,

          currency:
            true,

          amount:
            true,

          provider:
            true,

          providerTransactionId:
            true,

          providerReference:
            true,

          status:
            true,

          checkoutUrl:
            true,

          initiatedAt:
            true,

          completedAt:
            true,

          failedAt:
            true,

          verifiedAt:
            true,

          createdAt:
            true,

          updatedAt:
            true,
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    return {
      success:
        true,

      data:
        rows,
    };
  }

  /**
   * Caretaker commission payment deadline.
   *
   * Controlled by the ACTIVE PricingPolicy.
   */
  private getSettlementDeadlineDays(
    rules: Prisma.JsonValue | null | undefined,
  ) {
    const raw =
      rules &&
      typeof rules === 'object' &&
      !Array.isArray(rules)
        ? rules as Record<string, unknown>
        : {};

    const configured =
      Number(
        raw.settlementDeadlineDays,
      );

    if (
      Number.isInteger(configured) &&
      configured >= 1 &&
      configured <= 30
    ) {
      return configured;
    }

    /*
     * Compatibility fallback for pricing policies created
     * before financeSettlementRules was introduced.
     */
    return 7;
  }

  /**
   * Client contract payment deadline after the weekly bill
   * becomes payable.
   *
   * 0 means immediately due.
   */
  private getContractClientPaymentDueDays(
    rules: Prisma.JsonValue | null | undefined,
  ) {
    const raw =
      rules &&
      typeof rules === 'object' &&
      !Array.isArray(rules)
        ? rules as Record<string, unknown>
        : {};

    const configured =
      Number(
        raw.contractClientPaymentDueDays,
      );

    if (
      Number.isInteger(configured) &&
      configured >= 0 &&
      configured <= 30
    ) {
      return configured;
    }

    /*
     * MVP1 compatibility/default:
     * weekly payment becomes due immediately after the
     * billing period is ready for settlement.
     */
    return 0;
  }

  /**
   * The threshold separating a normal CareTake contract
   * shift from extended care.
   *
   * This is owned by PricingPolicy.normalPaidDailyMinutes.
   */
  private getSingleShiftThresholdMinutes(
    policy: {
      normalPaidDailyMinutes: number;
    },
  ) {
    const configured =
      Number(
        policy.normalPaidDailyMinutes,
      );

    if (
      Number.isInteger(configured) &&
      configured > 0 &&
      configured <=
        24 * 60
    ) {
      return configured;
    }

    /*
     * Compatibility fallback only.
     * New active policies should explicitly carry this value.
     */
    return 480;
  }

  private async getCommissionPolicy() {
    const now =
      new Date();

    const policy =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,
          commissionPercent: {
            not: null,
          },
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

    if (
      !policy ||
      policy.commissionPercent ===
        null
    ) {
      throw new BadRequestException(
        'No active commission percentage is configured',
      );
    }

    return policy;
  }

  private async assertContractParticipant(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        select: {
          id: true,
          clientId: true,
          primaryCaretakerId:
            true,
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      role === Role.CLIENT
    ) {
      if (
        contract.clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'You do not have access to this contract',
        );
      }

      return contract;
    }

    if (
      role === Role.CARETAKER
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            userId,
          },
          select: {
            id: true,
          },
        });

      if (
        !caretaker
      ) {
        throw new ForbiddenException(
          'You do not have access to this contract',
        );
      }

      if (
        caretaker.id ===
        contract.primaryCaretakerId
      ) {
        return contract;
      }

      const assignedOccurrence =
        await this.prisma.contractSession.findFirst({
          where: {
            contractId:
              contract.id,

            assignedCaretakerId:
              caretaker.id,
          },

          select: {
            id: true,
          },
        });

      if (
        !assignedOccurrence
      ) {
        throw new ForbiddenException(
          'You do not have access to this contract',
        );
      }

      return contract;
    }

    throw new ForbiddenException();
  }

  private async caretakerUserId(
    caretakerId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id:
            caretakerId,
        },
        select: {
          userId: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return caretaker.userId;
  }

  private async contractClientId(
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        select: {
          clientId: true,
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    return contract.clientId;
  }
}
