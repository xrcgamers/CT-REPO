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
  NotificationService,
} from '../communications/notification.service';
import {
  ConfirmContractPaymentDto,
} from './dto/confirm-contract-payment.dto';
import {
  DeclareContractPaymentDto,
} from './dto/declare-contract-payment.dto';

@Injectable()
export class ContractFinanceService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly notifications:
      NotificationService,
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

    const periods =
      await this.prisma.contractBillingPeriod.findMany({
        where: {
          contractId:
            contract.id,
        },
        include: {
          physicalPayments: {
            orderBy: {
              createdAt:
                'desc',
            },
          },
          commissionObligations:
            role === Role.CARETAKER,
        },
        orderBy: {
          periodNumber:
            'asc',
        },
      });

    return {
      success: true,
      data:
        periods,
    };
  }

  async declarePayment(
    userId: string,
    role: Role,
    contractId: string,
    periodId: string,
    dto: DeclareContractPaymentDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can declare a contract payment',
      );
    }

    const period =
      await this.prisma.contractBillingPeriod.findFirst({
        where: {
          id:
            periodId,
          contractId,
          contract: {
            clientId:
              userId,
          },
        },
        include: {
          contract: {
            select: {
              id: true,
              publicCode: true,
              clientId: true,
              primaryCaretakerId:
                true,
              pricingSnapshot: {
                select: {
                  currency: true,
                },
              },
            },
          },
          physicalPayments: {
            where: {
              status: {
                not:
                  PhysicalPaymentStatus.CANCELLED,
              },
            },
            select: {
              declaredAmount:
                true,
            },
          },
        },
      });

    if (!period) {
      throw new NotFoundException(
        'Contract billing period not found',
      );
    }

    if (
      !period.contract
        .primaryCaretakerId
    ) {
      throw new BadRequestException(
        'The contract does not have a primary caretaker',
      );
    }

    if (
      period.outstandingAmount <=
      0
    ) {
      throw new BadRequestException(
        'This billing period is already fully settled',
      );
    }

    const alreadyDeclared =
      period.physicalPayments.reduce(
        (
          total,
          payment,
        ) =>
          total +
          payment.declaredAmount,
        0,
      );

    const remainingDeclarable =
      Math.max(
        0,
        period.amountDue -
          alreadyDeclared,
      );

    if (
      dto.amount >
      remainingDeclarable
    ) {
      throw new BadRequestException(
        `Declared amount exceeds the remaining undeclared amount of ${remainingDeclarable}`,
      );
    }

    const payment =
      await this.prisma.physicalPaymentRecord.create({
        data: {
          contractBillingPeriodId:
            period.id,
          clientId:
            userId,
          caretakerId:
            period.contract
              .primaryCaretakerId,
          currency:
            period.contract
              .pricingSnapshot
              ?.currency ??
            'UGX',
          expectedAmount:
            period.amountDue,
          declaredAmount:
            dto.amount,
          confirmedReceivedAmount:
            0,
          status:
            PhysicalPaymentStatus.DECLARED_BY_CLIENT,
          declaredByClientAt:
            new Date(),
          notes:
            dto.notes?.trim(),
        },
      });

    await this.notifications.create({
      userId:
        await this.caretakerUserId(
          period.contract
            .primaryCaretakerId,
        ),
      type:
        NotificationType.PHYSICAL_PAYMENT_DECLARED,
      title:
        'Contract payment declared',
      body:
        `The client marked ${dto.amount.toLocaleString()} ${payment.currency} as paid for contract ${period.contract.publicCode}.`,
      referenceType:
        'CONTRACT_BILLING_PERIOD',
      referenceId:
        period.id,
      actionRequired:
        true,
      data: {
        contractId:
          period.contract.id,
        contractBillingPeriodId:
          period.id,
        physicalPaymentId:
          payment.id,
        declaredAmount:
          payment.declaredAmount,
      },
    });

    return {
      success: true,
      message:
        'Payment declaration recorded. Waiting for caretaker confirmation.',
      data:
        payment,
    };
  }

  async confirmPayment(
    userId: string,
    role: Role,
    paymentId: string,
    dto: ConfirmContractPaymentDto,
  ) {
    if (
      role !== Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the caretaker can confirm receipt',
      );
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          id: true,
          userId: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    const commissionPolicy =
      await this.getCommissionPolicy();

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const payment =
            await tx.physicalPaymentRecord.findFirst({
              where: {
                id:
                  paymentId,
                caretakerId:
                  caretaker.id,
                contractBillingPeriodId: {
                  not: null,
                },
              },
              include: {
                contractBillingPeriod: {
                  include: {
                    contract: {
                      select: {
                        id: true,
                        publicCode:
                          true,
                        clientId:
                          true,
                      },
                    },
                  },
                },
              },
            });

          if (
            !payment ||
            !payment.contractBillingPeriod
          ) {
            throw new NotFoundException(
              'Contract physical payment not found',
            );
          }

          if (
            payment.status ===
              PhysicalPaymentStatus.CANCELLED ||
            payment.status ===
              PhysicalPaymentStatus.DISPUTED
          ) {
            throw new BadRequestException(
              `Payment cannot be confirmed from ${payment.status}`,
            );
          }

          if (
            dto.receivedAmount >
            payment.declaredAmount
          ) {
            throw new BadRequestException(
              'Confirmed amount cannot exceed the amount declared by the client',
            );
          }

          if (
            dto.receivedAmount <
            payment.confirmedReceivedAmount
          ) {
            throw new BadRequestException(
              'Confirmed amount cannot be reduced; use a financial adjustment/reversal workflow',
            );
          }

          const delta =
            dto.receivedAmount -
            payment.confirmedReceivedAmount;

          if (
            delta === 0
          ) {
            const obligations =
              await tx.commissionObligation.findMany({
                where: {
                  physicalPaymentRecordId:
                    payment.id,
                },
              });

            return {
              payment,
              period:
                payment.contractBillingPeriod,
              obligations,
              delta: 0,
            };
          }

          const period =
            await tx.contractBillingPeriod.findUnique({
              where: {
                id:
                  payment.contractBillingPeriod.id,
              },
            });

          if (!period) {
            throw new NotFoundException(
              'Billing period not found',
            );
          }

          if (
            period.amountConfirmedReceived +
              delta >
            period.amountDue
          ) {
            throw new BadRequestException(
              'Confirmation would exceed the billing period amount due',
            );
          }

          const now =
            new Date();

          const paymentStatus =
            dto.receivedAmount ===
            payment.declaredAmount
              ? PhysicalPaymentStatus.CONFIRMED_RECEIVED
              : PhysicalPaymentStatus.PARTIALLY_CONFIRMED;

          const updatedPayment =
            await tx.physicalPaymentRecord.update({
              where: {
                id:
                  payment.id,
              },
              data: {
                confirmedReceivedAmount:
                  dto.receivedAmount,
                caretakerConfirmedAt:
                  now,
                status:
                  paymentStatus,
              },
            });

          const newConfirmed =
            period.amountConfirmedReceived +
            delta;

          const updatedPeriod =
            await tx.contractBillingPeriod.update({
              where: {
                id:
                  period.id,
              },
              data: {
                amountConfirmedReceived:
                  newConfirmed,
                outstandingAmount:
                  Math.max(
                    0,
                    period.amountDue -
                      newConfirmed,
                  ),
              },
            });

          const commissionRate =
            commissionPolicy.commissionPercent!;

          const commissionAmount =
            Math.round(
              delta *
                (
                  Number(
                    commissionRate,
                  ) /
                  100
                ),
            );

          const settlementDeadlineDays =
            this.getSettlementDeadlineDays(
              commissionPolicy.financeSettlementRules,
            );

          const dueAt =
            new Date(
              now.getTime() +
                settlementDeadlineDays *
                  24 *
                  60 *
                  60 *
                  1000,
            );

          const obligation =
            commissionAmount >
            0
              ? await tx.commissionObligation.create({
                  data: {
                    caretakerId:
                      caretaker.id,
                    physicalPaymentRecordId:
                      payment.id,
                    contractBillingPeriodId:
                      period.id,
                    currency:
                      payment.currency,
                    sourceAmount:
                      delta,
                    commissionRate:
                      commissionRate,
                    amountDue:
                      commissionAmount,
                    amountPaid:
                      0,
                    dueAt,
                    status:
                      CommissionStatus.DUE,
                  },
                })
              : null;

          await tx.ledgerEntry.create({
            data: {
              entryType:
                LedgerEntryType.PHYSICAL_PAYMENT,
              direction:
                LedgerDirection.CREDIT,
              currency:
                payment.currency,
              amount:
                delta,
              userId:
                caretaker.userId,
              contractId:
                payment.contractBillingPeriod.contract.id,
              physicalPaymentId:
                payment.id,
              description:
                'Contract physical payment confirmed received',
              metadata: {
                contractBillingPeriodId:
                  period.id,
                periodNumber:
                  period.periodNumber,
              },
            },
          });

          await tx.ledgerEntry.create({
            data: {
              entryType:
                LedgerEntryType.CT_EARNING,
              direction:
                LedgerDirection.CREDIT,
              currency:
                payment.currency,
              amount:
                delta,
              userId:
                caretaker.userId,
              contractId:
                payment.contractBillingPeriod.contract.id,
              physicalPaymentId:
                payment.id,
              description:
                'Caretaker contract earning confirmed',
              metadata: {
                contractBillingPeriodId:
                  period.id,
                periodNumber:
                  period.periodNumber,
              },
            },
          });

          if (
            obligation
          ) {
            await tx.ledgerEntry.create({
              data: {
                entryType:
                  LedgerEntryType.COMMISSION_DUE,
                direction:
                  LedgerDirection.DEBIT,
                currency:
                  payment.currency,
                amount:
                  obligation.amountDue,
                userId:
                  caretaker.userId,
                contractId:
                  payment.contractBillingPeriod.contract.id,
                physicalPaymentId:
                  payment.id,
                commissionObligationId:
                  obligation.id,
                description:
                  'Caretake commission due from confirmed contract payment',
                metadata: {
                  contractBillingPeriodId:
                    period.id,
                  periodNumber:
                    period.periodNumber,
                  sourceAmount:
                    delta,
                  commissionRate:
                    Number(
                      commissionRate,
                    ),
                },
              },
            });
          }

          return {
            payment:
              updatedPayment,
            period:
              updatedPeriod,
            obligations:
              obligation
                ? [
                    obligation,
                  ]
                : [],
            delta,
          };
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

    if (
      result.delta >
      0
    ) {
      await this.notifications.create({
        userId:
          result.period
            .contractId
          ? await this.contractClientId(
              result.period
                .contractId,
            )
          : '',
        type:
          NotificationType.PHYSICAL_PAYMENT_CONFIRMED,
        title:
          'Contract payment confirmed',
        body:
          `Your caretaker confirmed receipt of ${result.delta.toLocaleString()} ${result.payment.currency}.`,
        referenceType:
          'CONTRACT_BILLING_PERIOD',
        referenceId:
          result.period.id,
        actionRequired:
          false,
        data: {
          contractBillingPeriodId:
            result.period.id,
          physicalPaymentId:
            result.payment.id,
          confirmedDelta:
            result.delta,
        },
      });

      if (
        result.obligations.length >
        0
      ) {
        const obligation =
          result.obligations[0];

        await this.notifications.create({
          userId,
          type:
            NotificationType.COMMISSION_DUE,
          title:
            'Caretake commission due',
          body:
            `${obligation.amountDue.toLocaleString()} ${obligation.currency} commission is now due.`,
          referenceType:
            'COMMISSION_OBLIGATION',
          referenceId:
            obligation.id,
          actionRequired:
            true,
          data: {
            commissionObligationId:
              obligation.id,
            contractBillingPeriodId:
              result.period.id,
            dueAt:
              obligation.dueAt.toISOString(),
          },
        });
      }
    }

    return {
      success: true,
      idempotent:
        result.delta ===
        0,
      message:
        result.delta ===
        0
          ? 'Receipt amount was already confirmed'
          : 'Contract payment receipt confirmed',
      data:
        result,
    };
  }

  async listMyContractPayments(
    userId: string,
    role: Role,
  ) {
    if (
      role === Role.CLIENT
    ) {
      const rows =
        await this.prisma.physicalPaymentRecord.findMany({
          where: {
            clientId:
              userId,
            contractBillingPeriodId: {
              not: null,
            },
          },
          include: {
            contractBillingPeriod: {
              include: {
                contract: {
                  select: {
                    id: true,
                    publicCode: true,
                    serviceType: true,
                  },
                },
              },
            },
          },
          orderBy: {
            createdAt:
              'desc',
          },
        });

      return {
        success: true,
        data: rows,
      };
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

      if (!caretaker) {
        throw new NotFoundException(
          'Caretaker profile not found',
        );
      }

      const rows =
        await this.prisma.physicalPaymentRecord.findMany({
          where: {
            caretakerId:
              caretaker.id,
            contractBillingPeriodId: {
              not: null,
            },
          },
          include: {
            contractBillingPeriod: {
              include: {
                contract: {
                  select: {
                    id: true,
                    publicCode: true,
                    serviceType: true,
                  },
                },
              },
            },
            commissionObligations:
              true,
          },
          orderBy: {
            createdAt:
              'desc',
          },
        });

      return {
        success: true,
        data: rows,
      };
    }

    throw new ForbiddenException();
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
        !caretaker ||
        caretaker.id !==
          contract.primaryCaretakerId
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
