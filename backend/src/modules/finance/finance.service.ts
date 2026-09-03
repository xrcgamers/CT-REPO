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
  PhysicalPaymentStatus,
  PricingPolicyStatus,
  Prisma,
  Role,
  SessionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  ConfirmPhysicalPaymentDto,
} from './dto/confirm-physical-payment.dto';
import {
  DeclarePhysicalPaymentDto,
} from './dto/declare-physical-payment.dto';
import {
  COMMISSION_DUE_DAYS,
} from './finance.constants';

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async listMyPhysicalPayments(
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
          },
          include: {
            booking: {
              select: {
                id: true,
                publicCode: true,
                serviceType: true,
              },
            },
            commissionObligations: true,
          },
          orderBy: {
            createdAt: 'desc',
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
        await this.getCaretakerForUser(
          userId,
        );

      const rows =
        await this.prisma.physicalPaymentRecord.findMany({
          where: {
            caretakerId:
              caretaker.id,
          },
          include: {
            booking: {
              select: {
                id: true,
                publicCode: true,
                serviceType: true,
              },
            },
            commissionObligations: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
        });

      return {
        success: true,
        data: rows,
      };
    }

    throw new ForbiddenException(
      'This finance view is only available to clients and caretakers',
    );
  }

  async getPhysicalPayment(
    userId: string,
    role: Role,
    paymentId: string,
  ) {
    const payment =
      await this.prisma.physicalPaymentRecord.findUnique({
        where: {
          id:
            paymentId,
        },
        include: {
          booking: {
            select: {
              id: true,
              publicCode: true,
              serviceType: true,
            },
          },
          commissionObligations: true,
        },
      });

    if (!payment) {
      throw new NotFoundException(
        'Physical payment record not found',
      );
    }

    await this.assertPhysicalPaymentAccess(
      userId,
      role,
      payment.clientId,
      payment.caretakerId,
    );

    return {
      success: true,
      data: payment,
    };
  }

  async declareBookingPhysicalPayment(
    userId: string,
    role: Role,
    sessionId: string,
    dto: DeclarePhysicalPaymentDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can declare a physical payment',
      );
    }

    const session =
      await this.prisma.session.findUnique({
        where: {
          id:
            sessionId,
        },
        include: {
          booking: {
            include: {
              pricingSnapshot: true,
            },
          },
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Session not found',
      );
    }

    if (
      session.clientId !==
      userId
    ) {
      throw new ForbiddenException(
        'This session does not belong to you',
      );
    }

    if (
      session.status !==
        SessionStatus.COMPLETED &&
      session.status !==
        SessionStatus.COMPLETED_AUTO
    ) {
      throw new BadRequestException(
        'Physical payment can only be declared after the session is completed',
      );
    }

    if (
      !session.booking
        .pricingSnapshot
    ) {
      throw new BadRequestException(
        'This booking does not have a pricing snapshot',
      );
    }

    const existing =
      await this.prisma.physicalPaymentRecord.findFirst({
        where: {
          bookingId:
            session.bookingId,
          clientId:
            userId,
          caretakerId:
            session.caretakerId,
          status: {
            not:
              PhysicalPaymentStatus.CANCELLED,
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    if (existing) {
      throw new BadRequestException(
        'A physical payment declaration already exists for this booking',
      );
    }

    const expectedAmount =
      session.booking
        .pricingSnapshot
        .finalAmount;

    const now =
      new Date();

    const payment =
      await this.prisma.physicalPaymentRecord.create({
        data: {
          bookingId:
            session.bookingId,
          contractBillingPeriodId:
            null,
          clientId:
            userId,
          caretakerId:
            session.caretakerId,
          currency:
            session.booking
              .pricingSnapshot
              .currency,
          expectedAmount,
          declaredAmount:
            dto.declaredAmount,
          confirmedReceivedAmount:
            0,
          status:
            PhysicalPaymentStatus.DECLARED_BY_CLIENT,
          declaredByClientAt:
            now,
          notes:
            dto.notes?.trim(),
        },
      });

    return {
      success: true,
      message:
        'Physical payment declared. Waiting for caretaker confirmation.',
      data: {
        payment,
        amountDifference:
          dto.declaredAmount -
          expectedAmount,
      },
    };
  }

  async confirmPhysicalPayment(
    userId: string,
    role: Role,
    paymentId: string,
    dto: ConfirmPhysicalPaymentDto,
  ) {
    if (
      role !== Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the caretaker can confirm receipt of a physical payment',
      );
    }

    const caretaker =
      await this.getCaretakerForUser(
        userId,
      );

    const payment =
      await this.prisma.physicalPaymentRecord.findUnique({
        where: {
          id:
            paymentId,
        },
      });

    if (!payment) {
      throw new NotFoundException(
        'Physical payment record not found',
      );
    }

    if (
      payment.caretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException(
        'This payment does not belong to you',
      );
    }

    if (
      payment.status ===
        PhysicalPaymentStatus.DISPUTED ||
      payment.status ===
        PhysicalPaymentStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Payment cannot be confirmed from ${payment.status}`,
      );
    }

    if (
      dto.confirmedReceivedAmount >
      payment.declaredAmount
    ) {
      throw new BadRequestException(
        'Confirmed amount cannot be greater than the amount declared by the client',
      );
    }

    if (
      dto.confirmedReceivedAmount <
      payment.confirmedReceivedAmount
    ) {
      throw new BadRequestException(
        'Confirmed received amount cannot be reduced',
      );
    }

    if (
      dto.confirmedReceivedAmount ===
        payment.confirmedReceivedAmount &&
      (
        payment.status ===
          PhysicalPaymentStatus.PARTIALLY_CONFIRMED ||
        payment.status ===
          PhysicalPaymentStatus.CONFIRMED_RECEIVED
      )
    ) {
      const existingObligations =
        await this.prisma.commissionObligation.findMany({
          where: {
            physicalPaymentRecordId:
              payment.id,
          },
          orderBy: {
            createdAt: 'asc',
          },
        });

      return {
        success: true,
        message:
          'This received amount is already confirmed',
        data: {
          payment,
          commissionObligations:
            existingObligations,
        },
      };
    }

    const commissionPolicy =
      await this.getCommissionPolicy();

    const commissionRateNumber =
      Number(
        commissionPolicy
          .commissionPercent,
      );

    const newlyConfirmedAmount =
      dto.confirmedReceivedAmount -
      payment.confirmedReceivedAmount;

    if (
      newlyConfirmedAmount <=
      0
    ) {
      throw new BadRequestException(
        'There is no new received amount to confirm',
      );
    }

    const commissionAmount =
      Math.round(
        newlyConfirmedAmount *
          (
            commissionRateNumber /
            100
          ),
      );

    const nextStatus =
      dto.confirmedReceivedAmount ===
      payment.declaredAmount
        ? PhysicalPaymentStatus.CONFIRMED_RECEIVED
        : PhysicalPaymentStatus.PARTIALLY_CONFIRMED;

    const now =
      new Date();

    const dueAt =
      new Date(
        now.getTime() +
          COMMISSION_DUE_DAYS *
            24 *
            60 *
            60 *
            1000,
      );

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.physicalPaymentRecord.findUnique({
              where: {
                id:
                  payment.id,
              },
            });

          if (!current) {
            throw new NotFoundException(
              'Physical payment record not found',
            );
          }

          if (
            dto.confirmedReceivedAmount <
            current.confirmedReceivedAmount
          ) {
            throw new BadRequestException(
              'Confirmed received amount cannot be reduced',
            );
          }

          const delta =
            dto.confirmedReceivedAmount -
            current.confirmedReceivedAmount;

          if (
            delta <= 0
          ) {
            const obligations =
              await tx.commissionObligation.findMany({
                where: {
                  physicalPaymentRecordId:
                    current.id,
                },
              });

            return {
              payment:
                current,
              obligation:
                obligations[
                  obligations.length -
                    1
                ] ?? null,
              idempotent:
                true,
            };
          }

          const deltaCommission =
            Math.round(
              delta *
                (
                  commissionRateNumber /
                  100
                ),
            );

          const updatedPayment =
            await tx.physicalPaymentRecord.update({
              where: {
                id:
                  current.id,
              },
              data: {
                confirmedReceivedAmount:
                  dto.confirmedReceivedAmount,
                status:
                  dto.confirmedReceivedAmount ===
                  current.declaredAmount
                    ? PhysicalPaymentStatus.CONFIRMED_RECEIVED
                    : PhysicalPaymentStatus.PARTIALLY_CONFIRMED,
                caretakerConfirmedAt:
                  now,
                notes:
                  dto.notes?.trim() ??
                  current.notes,
              },
            });

          const obligation =
            await tx.commissionObligation.create({
              data: {
                caretakerId:
                  current.caretakerId,
                physicalPaymentRecordId:
                  current.id,
                contractBillingPeriodId:
                  null,
                currency:
                  current.currency,
                sourceAmount:
                  delta,
                commissionRate:
                  new Prisma.Decimal(
                    commissionRateNumber,
                  ),
                amountDue:
                  deltaCommission,
                amountPaid:
                  0,
                dueAt,
                status:
                  CommissionStatus.DUE,
              },
            });

          await tx.ledgerEntry.create({
            data: {
              entryType:
                LedgerEntryType.PHYSICAL_PAYMENT,
              direction:
                LedgerDirection.CREDIT,
              currency:
                current.currency,
              amount:
                delta,
              userId,
              bookingId:
                current.bookingId,
              physicalPaymentId:
                current.id,
              description:
                'Caretaker confirmed physical payment received from client',
              createdById:
                userId,
              metadata: {
                declaredAmount:
                  current.declaredAmount,
                newlyConfirmedAmount:
                  delta,
                cumulativeConfirmedAmount:
                  dto.confirmedReceivedAmount,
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
                current.currency,
              amount:
                delta,
              userId,
              bookingId:
                current.bookingId,
              physicalPaymentId:
                current.id,
              description:
                'Caretaker earning recognized after physical payment confirmation',
              createdById:
                userId,
            },
          });

          if (
            deltaCommission >
            0
          ) {
            await tx.ledgerEntry.create({
              data: {
                entryType:
                  LedgerEntryType.COMMISSION_DUE,
                direction:
                  LedgerDirection.DEBIT,
                currency:
                  current.currency,
                amount:
                  deltaCommission,
                userId,
                bookingId:
                  current.bookingId,
                physicalPaymentId:
                  current.id,
                commissionObligationId:
                  obligation.id,
                description:
                  'Caretake commission due from confirmed caretaker receipt',
                createdById:
                  userId,
                metadata: {
                  commissionPercent:
                    commissionRateNumber,
                  sourceAmount:
                    delta,
                  dueAt:
                    dueAt.toISOString(),
                },
              },
            });
          }

          return {
            payment:
              updatedPayment,
            obligation,
            idempotent:
              false,
          };
        },
      );

    return {
      success: true,
      message:
        nextStatus ===
        PhysicalPaymentStatus.CONFIRMED_RECEIVED
          ? 'Physical payment fully confirmed'
          : 'Physical payment partially confirmed',
      data: {
        ...result,
        newlyConfirmedAmount,
        commissionAmount,
      },
    };
  }

  async listMyCommissionObligations(
    userId: string,
    role: Role,
  ) {
    if (
      role !== Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only caretakers can view commission obligations',
      );
    }

    const caretaker =
      await this.getCaretakerForUser(
        userId,
      );

    const obligations =
      await this.prisma.commissionObligation.findMany({
        where: {
          caretakerId:
            caretaker.id,
        },
        include: {
          physicalPayment: {
            include: {
              booking: {
                select: {
                  id: true,
                  publicCode: true,
                  serviceType: true,
                },
              },
            },
          },
          transactionItems: true,
        },
        orderBy: [
          {
            status: 'asc',
          },
          {
            dueAt: 'asc',
          },
        ],
      });

    const totals =
      obligations.reduce(
        (
          acc,
          obligation,
        ) => {
          const outstanding =
            Math.max(
              0,
              obligation.amountDue -
                obligation.amountPaid,
            );

          acc.amountDue +=
            obligation.amountDue;
          acc.amountPaid +=
            obligation.amountPaid;
          acc.outstanding +=
            outstanding;

          return acc;
        },
        {
          amountDue: 0,
          amountPaid: 0,
          outstanding: 0,
        },
      );

    return {
      success: true,
      data: {
        totals,
        obligations,
      },
    };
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
                    lte:
                      now,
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
                    gt:
                      now,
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

    if (
      !policy ||
      policy.commissionPercent ===
        null
    ) {
      throw new BadRequestException(
        'Commission percentage is not configured in the active pricing policy',
      );
    }

    const commission =
      Number(
        policy.commissionPercent,
      );

    if (
      !Number.isFinite(
        commission,
      ) ||
      commission < 0 ||
      commission > 100
    ) {
      throw new BadRequestException(
        'Active pricing policy has an invalid commission percentage',
      );
    }

    return policy;
  }

  private async getCaretakerForUser(
    userId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          id: true,
          userId: true,
          publicCode: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return caretaker;
  }

  private async assertPhysicalPaymentAccess(
    userId: string,
    role: Role,
    clientId: string,
    caretakerId: string,
  ) {
    if (
      role === Role.CLIENT
    ) {
      if (
        clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'You do not have access to this payment',
        );
      }

      return;
    }

    if (
      role === Role.CARETAKER
    ) {
      const caretaker =
        await this.getCaretakerForUser(
          userId,
        );

      if (
        caretaker.id !==
        caretakerId
      ) {
        throw new ForbiddenException(
          'You do not have access to this payment',
        );
      }

      return;
    }

    throw new ForbiddenException(
      'You do not have access to this payment',
    );
  }
}
