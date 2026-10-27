// CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  AvailabilityStatus,
  BookingStatus,
  CommissionStatus,
  ContractSessionStatus,
  LedgerDirection,
  LedgerEntryType,
  NotificationType,
  PhysicalPaymentStatus,
  PricingPolicyStatus,
  Prisma,
  Role,
  SessionEventType,
  SessionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  NotificationService,
} from '../communications/notification.service';
import {
  ConfirmPhysicalPaymentDto,
} from './dto/confirm-physical-payment.dto';
import {
  DeclarePhysicalPaymentDto,
} from './dto/declare-physical-payment.dto';
import {
  COMMISSION_DUE_DAYS,
} from './finance.constants';
import { calculateActualBookingCharge } from './actual-booking-charge';

@Injectable()
export class FinanceService {
  private readonly logger = new Logger('FinanceService');
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly notificationService:
      NotificationService,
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

  async confirmBookingPhysicalPaymentReceived(
    userId: string,
    role: Role,
    sessionId: string,
    dto: DeclarePhysicalPaymentDto,
  ) {
    if (role !== Role.CARETAKER) {
      throw new ForbiddenException({
        code: 'PAYMENT_RECEIPT_CARETAKER_ONLY',
        message: 'Only the assigned caretaker can confirm receiving the client payment.',
      });
    }

    const caretaker = await this.getCaretakerForUser(userId);
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { booking: { include: { pricingSnapshot: true } } },
    });
    if (!session) throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'We could not find this care session.' });

    /*
     * Contract care is settled through ContractBillingPeriod.
     *
     * Never create an individual per-session payment record for a
     * materialized contract occurrence.
     *
     * Care completion and contract payment settlement are separate:
     *
     *   ContractSession completes operationally
     *   -> weekly billing period closes
     *   -> client pays caretaker
     *   -> caretaker confirms weekly receipt
     */
    if (
      session.booking.contractSessionId ||
      session.booking.contractId
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SESSION_USES_WEEKLY_BILLING',

        message:
          'Contract care is paid through the weekly contract bill after the billing week concludes.',
      });
    }
    if (session.caretakerId !== caretaker.id) {
      throw new ForbiddenException({ code: 'PAYMENT_RECEIPT_NOT_ASSIGNED', message: 'Only the assigned caretaker can confirm payment for this session.' });
    }
    if (session.status !== SessionStatus.COMPLETION_CONFIRMED) {
      throw new BadRequestException({ code: 'PAYMENT_RECEIPT_NOT_READY', message: 'Confirm payment only after care completion has been confirmed.' });
    }
    const snapshot = session.booking.pricingSnapshot;
    if (!snapshot) throw new BadRequestException({ code: 'PAYMENT_AMOUNT_UNAVAILABLE', message: 'The confirmed booking amount is not available yet.' });
    if (session.actualWorkedSeconds == null) {
      throw new BadRequestException({
        code: 'ACTUAL_CARE_DURATION_UNAVAILABLE',
        message: 'The actual care duration is not finalized yet.',
      });
    }
    const charge = calculateActualBookingCharge(
      snapshot,
      session.actualWorkedSeconds,
    );
    const expectedAmount = charge.finalAmount;
    if (dto.declaredAmount !== expectedAmount) {
      throw new BadRequestException({
        code: 'PHYSICAL_PAYMENT_AMOUNT_MISMATCH',
        message: `Confirm the final actual-care amount of ${expectedAmount} ${snapshot.currency}.`,
      });
    }

    const existing = await this.prisma.physicalPaymentRecord.findFirst({
      where: { bookingId: session.bookingId, caretakerId: caretaker.id, status: { not: PhysicalPaymentStatus.CANCELLED } },
      orderBy: { createdAt: 'desc' },
    });
    if (existing?.status === PhysicalPaymentStatus.CONFIRMED_RECEIVED) {
      return { success: true, message: 'Payment receipt is already confirmed.', data: { payment: existing } };
    }
    if (existing) {
      return this.confirmPhysicalPayment(userId, role, existing.id, {
        confirmedReceivedAmount: expectedAmount,
        notes: dto.notes,
      });
    }

    const now = new Date();
    const payment = await this.prisma.physicalPaymentRecord.create({
      data: {
        bookingId: session.bookingId,
        contractBillingPeriodId: null,
        clientId: session.clientId,
        caretakerId: caretaker.id,
        currency: snapshot.currency,
        expectedAmount,
        declaredAmount: expectedAmount,
        confirmedReceivedAmount: 0,
        status: PhysicalPaymentStatus.DECLARED_BY_CLIENT,
        declaredByClientAt: now,
        notes: dto.notes?.trim(),
      },
    });
    // Compatibility note: the existing schema names the pre-confirmation state
    // DECLARED_BY_CLIENT. MVP1 no longer grants the Client authority to create it.
    // Keep the enum/column unchanged until the post-MVP1 schema cleanup.
    return this.confirmPhysicalPayment(userId, role, payment.id, {
      confirmedReceivedAmount: expectedAmount,
      notes: dto.notes,
    });
  }

  private paymentEconomicsFromSnapshot(snapshot: {
    finalAmount: number;
    calculationDetails: unknown;
  } | null | undefined, settledClientTotal?: number) {
    const details = (snapshot?.calculationDetails ?? {}) as Record<string, unknown>;
    const estimatedClientTotal = Math.max(0, Number(snapshot?.finalAmount ?? 0));
    const clientTransportAmount = Math.max(0, Number(details.clientTransportAmount ?? 0));
    const clientTotal = Math.max(
      0,
      Number(settledClientTotal ?? estimatedClientTotal),
    );
    const careAmount = settledClientTotal == null
      ? Math.max(0, Number(details.careAmount ?? clientTotal))
      : Math.max(0, clientTotal - clientTransportAmount);
    const subsidyAmount = Math.max(0, Number(details.caretakeTransportSubsidy ?? details.subsidyAmount ?? 0));
    const caretakerTransportAllowance = Math.max(
      0,
      Number(details.caretakerTransportAllowance ?? clientTransportAmount + subsidyAmount),
    );
    return {
      clientTotal,
      careAmount,
      clientTransportAmount,
      subsidyAmount,
      caretakerTransportAllowance,
      // MVP1 commission applies to the care service only. Caretake-funded
      // subsidy and transport allowance are never commissionable.
      commissionableAmount: careAmount,
      caretakerEconomicValue: careAmount + caretakerTransportAllowance,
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
        where: { id: paymentId },
        include: { booking: { include: { pricingSnapshot: true } } },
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

    const economics = this.paymentEconomicsFromSnapshot(
      payment.booking?.pricingSnapshot,
      payment.declaredAmount,
    );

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

    const confirmedRatio = payment.declaredAmount > 0
      ? newlyConfirmedAmount / payment.declaredAmount
      : 0;
    const newlyCommissionableAmount = Math.round(
      economics.commissionableAmount * confirmedRatio,
    );
    const commissionAmount = Math.round(
      newlyCommissionableAmount * (commissionRateNumber / 100),
    );

    const nextStatus =
      dto.confirmedReceivedAmount ===
      payment.declaredAmount
        ? PhysicalPaymentStatus.CONFIRMED_RECEIVED
        : PhysicalPaymentStatus.PARTIALLY_CONFIRMED;

    const now =
      new Date();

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

          const deltaRatio = current.declaredAmount > 0
            ? delta / current.declaredAmount
            : 0;
          const deltaCommissionableAmount = Math.round(
            economics.commissionableAmount * deltaRatio,
          );
          const deltaCommission = Math.round(
            deltaCommissionableAmount * (commissionRateNumber / 100),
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
                  deltaCommissionableAmount,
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

          const deltaSubsidy = Math.round(economics.subsidyAmount * deltaRatio);
          await tx.ledgerEntry.create({
            data: {
              entryType:
                LedgerEntryType.CT_EARNING,
              direction:
                LedgerDirection.CREDIT,
              currency:
                current.currency,
              amount:
                delta + deltaSubsidy,
              userId,
              bookingId:
                current.bookingId,
              physicalPaymentId:
                current.id,
              description:
                'Caretaker earning recognized after physical payment confirmation',
              createdById:
                userId,
              metadata: {
                clientPaymentReceived: delta,
                caretakeTransportSubsidy: deltaSubsidy,
                subsidyCommissionable: false,
              },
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
                    deltaCommissionableAmount,
                  subsidyExcluded:
                    economics.subsidyAmount,
                  dueAt:
                    dueAt.toISOString(),
                },
              },
            });
          }

          if (
            updatedPayment.status === PhysicalPaymentStatus.CONFIRMED_RECEIVED &&
            updatedPayment.bookingId
          ) {
            const linkedSession = await tx.session.findUnique({
              where: { bookingId: updatedPayment.bookingId },
            });
            if (
              linkedSession &&
              linkedSession.status === SessionStatus.COMPLETION_CONFIRMED
            ) {
              await tx.session.update({
                where: { id: linkedSession.id },
                data: {
                  status: SessionStatus.COMPLETED,
                  paymentConfirmedAt: now,
                  completedAt: now,
                },
              });
              await tx.booking.update({
                where: { id: linkedSession.bookingId },
                data: { status: BookingStatus.COMPLETED },
              });
              await tx.contractSession.updateMany({
                where: { booking: { id: linkedSession.bookingId } },
                data: { status: ContractSessionStatus.COMPLETED },
              });
              await tx.caretakerAssignment.updateMany({
                where: {
                  bookingId: linkedSession.bookingId,
                  caretakerId: linkedSession.caretakerId,
                  status: AssignmentStatus.ACTIVE,
                },
                data: { status: AssignmentStatus.COMPLETED },
              });
              await tx.caretakerProfile.update({
                where: { id: linkedSession.caretakerId },
                data: {
                  availabilityStatus: AvailabilityStatus.AVAILABLE,
                  totalJobs: { increment: 1 },
                  // `totalHours` is a legacy whole-number profile counter and
                  // cannot represent partial hours safely. Do not mutate it in
                  // MVP1 completion. Accurate worked time remains authoritative
                  // in Session.actualWorkedSeconds and is aggregated from sessions.

                },
              });
              await tx.sessionEvent.create({
                data: {
                  sessionId: linkedSession.id,
                  type: SessionEventType.PHYSICAL_PAYMENT_CONFIRMED,
                  actorId: userId,
                  occurredAt: now,
                  metadata: {
                    physicalPaymentId: updatedPayment.id,
                    confirmedReceivedAmount: updatedPayment.confirmedReceivedAmount,
                    bookingCompleted: true,
                  },
                },
              });
            }
          }

          return {
            payment: updatedPayment,
            obligation,
            idempotent: false,
          };
        },
      );

    if (
      !result.idempotent &&
      result.obligation &&
      result.obligation.amountDue >
        0
    ) {
      await this.safeNotify({
        userId,

        type:
          NotificationType.SYSTEM,

        title:
          'CareTake fee due',

        body:
          `A CareTake fee of ${result.obligation.currency} ${result.obligation.amountDue.toLocaleString()} is due for this one-off care payment.`,

        data: {
          event:
            'COMMISSION_OBLIGATION_CREATED',

          dueAt:
            result.obligation.dueAt.toISOString(),

          amountDue:
            result.obligation.amountDue,

          currency:
            result.obligation.currency,
        },

        referenceType:
          'CommissionObligation',

        referenceId:
          result.obligation.id,

        actionRequired:
          true,
      });
    }

    if (
      result.payment.status === PhysicalPaymentStatus.CONFIRMED_RECEIVED &&
      result.payment.bookingId
    ) {
      const booking = await this.prisma.booking.findUnique({
        where: { id: result.payment.bookingId },
        select: { clientId: true },
      });
      if (booking) {
        await this.safeNotify({
          userId: booking.clientId,
          type: 'PHYSICAL_PAYMENT_CONFIRMED',
          title: 'Payment received',
          body: 'The caretaker confirmed the physical payment. This booking is now complete.',
          referenceType: 'PhysicalPaymentRecord',
          referenceId: result.payment.id,
        });
      }
    }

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


  async getCaretakerEarnings(
    userId: string,
    role: Role,
  ) {
    if (role !== Role.CARETAKER) {
      throw new ForbiddenException({
        code: 'CARETAKER_ONLY',
        message: 'Only caretakers can view caretaker earnings.',
      });
    }

    const caretaker =
      await this.getCaretakerForUser(userId);

    const payments =
      await this.prisma.physicalPaymentRecord.findMany({
        where: {
          caretakerId: caretaker.id,
          bookingId: { not: null },
          status: {
            not: PhysicalPaymentStatus.CANCELLED,
          },
        },
        include: {
          booking: {
            select: {
              id: true,
              publicCode: true,
              serviceType: true,
              requestedStartAt: true,
              pricingSnapshot: {
                select: {
                  currency: true,
                  finalAmount: true,
                  calculationDetails: true,
                },
              },
              session: {
                select: {
                  completedAt: true,
                  actualWorkedSeconds: true,
                },
              },
            },
          },
          commissionObligations: {
            select: {
              id: true,
              amountDue: true,
              amountPaid: true,
              dueAt: true,
              status: true,
            },
            orderBy: {
              createdAt: 'asc',
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    const jobs = payments.map((payment) => {
      const snapshot =
        payment.booking?.pricingSnapshot;
      const economics =
        this.paymentEconomicsFromSnapshot(snapshot);

      const confirmedRatio =
        payment.declaredAmount > 0
          ? Math.min(
              1,
              Math.max(
                0,
                payment.confirmedReceivedAmount /
                  payment.declaredAmount,
              ),
            )
          : 0;

      const careEarnings = Math.round(
        economics.careAmount *
          confirmedRatio,
      );

      const clientTransportReceived =
        Math.round(
          economics.clientTransportAmount *
            confirmedRatio,
        );

      const transportSubsidy =
        Math.round(
          economics.subsidyAmount *
            confirmedRatio,
        );

      const transportAllowance =
        Math.round(
          economics.caretakerTransportAllowance *
            confirmedRatio,
        );

      // confirmedReceivedAmount is the money physically received
      // from the client and therefore already includes the client's
      // transport contribution. Only the Caretake-funded subsidy is
      // added to obtain the caretaker's total economic earnings.
      const grossEarnings =
        payment.confirmedReceivedAmount +
        transportSubsidy;

      const caretakeFee = payment.commissionObligations.reduce(
        (sum, row) =>
          sum + Math.max(0, row.amountDue),
        0,
      );

      const caretakeFeePaid =
        payment.commissionObligations.reduce(
          (sum, row) =>
            sum +
            Math.min(
              Math.max(0, row.amountPaid),
              Math.max(0, row.amountDue),
            ),
        0,
      );

      const caretakeFeeOutstanding =
        Math.max(
          0,
          caretakeFee - caretakeFeePaid,
        );

      return {
        paymentId: payment.id,
        bookingId: payment.bookingId,
        bookingPublicCode:
          payment.booking?.publicCode ?? null,
        serviceType:
          payment.booking?.serviceType ?? null,
        scheduledStartAt:
          payment.booking?.requestedStartAt ?? null,
        completedAt:
          payment.booking?.session?.completedAt ?? null,
        actualWorkedSeconds:
          payment.booking?.session?.actualWorkedSeconds ?? null,

        currency:
          snapshot?.currency ??
          payment.currency,

        paymentStatus:
          payment.status,

        clientPaymentReceived:
          payment.confirmedReceivedAmount,

        careEarnings,
        clientTransportReceived,
        transportSubsidy,
        transportAllowance,

        grossEarnings,
        caretakeFee,
        caretakeFeePaid,
        caretakeFeeOutstanding,

        // Net is economic earnings after the full Caretake fee for
        // this job, whether that fee has already been settled or not.
        netEarnings:
          Math.max(
            0,
            grossEarnings - caretakeFee,
          ),

        feeStatus:
          caretakeFeeOutstanding <= 0
            ? 'SETTLED'
            : payment.commissionObligations.some(
                (row) =>
                  row.status === CommissionStatus.OVERDUE,
              )
              ? 'OVERDUE'
              : 'DUE',

        declaredAt:
          payment.declaredByClientAt,
        confirmedAt:
          payment.caretakerConfirmedAt,
      };
    });

    const completedJobs =
      jobs.filter(
        (job) =>
          job.paymentStatus ===
          PhysicalPaymentStatus.CONFIRMED_RECEIVED,
      );

    const totals =
      completedJobs.reduce(
        (sum, job) => ({
          grossEarnings:
            sum.grossEarnings +
            job.grossEarnings,
          careEarnings:
            sum.careEarnings +
            job.careEarnings,
          transportAllowance:
            sum.transportAllowance +
            job.transportAllowance,
          caretakeFees:
            sum.caretakeFees +
            job.caretakeFee,
          caretakeFeesPaid:
            sum.caretakeFeesPaid +
            job.caretakeFeePaid,
          caretakeFeesOutstanding:
            sum.caretakeFeesOutstanding +
            job.caretakeFeeOutstanding,
          netEarnings:
            sum.netEarnings +
            job.netEarnings,
        }),
        {
          grossEarnings: 0,
          careEarnings: 0,
          transportAllowance: 0,
          caretakeFees: 0,
          caretakeFeesPaid: 0,
          caretakeFeesOutstanding: 0,
          netEarnings: 0,
        },
      );

    return {
      success: true,
      data: {
        currency:
          completedJobs[0]?.currency ??
          jobs[0]?.currency ??
          'UGX',
        completedJobCount:
          completedJobs.length,
        totals,
        jobs,
      },
    };
  }

  async getCaretakerSettlementStatus(
    userId: string,
    role: Role,
  ) {
    if (role !== Role.CARETAKER) {
      throw new ForbiddenException({
        code: 'CARETAKER_ONLY',
        message: 'Only caretakers can view commission settlement status.',
      });
    }

    const caretaker = await this.getCaretakerForUser(userId);
    const policy = await this.prisma.pricingPolicy.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { version: 'desc' },
      select: { financeSettlementRules: true },
    });

    const raw = (policy?.financeSettlementRules ?? {}) as Record<string, unknown>;
    const thresholdAmount = Math.max(0, Number(raw.thresholdAmount ?? 50000));
    const settlementDeadlineDays =
      this.getSettlementDeadlineDays(
        policy?.financeSettlementRules,
      );
    const gracePeriodDays = Math.max(0, Number(raw.gracePeriodDays ?? 2));
    const restrictMatchingWhenOverdue = raw.restrictMatchingWhenOverdue !== false;

    const obligations = await this.prisma.commissionObligation.findMany({
      where: {
        caretakerId: caretaker.id,
        status: { in: [CommissionStatus.DUE, CommissionStatus.OVERDUE, CommissionStatus.PAYMENT_PENDING] },
      },
      select: { amountDue: true, amountPaid: true, dueAt: true, status: true },
    });

    const outstandingAmount = obligations.reduce(
      (sum, row) => sum + Math.max(0, row.amountDue - row.amountPaid),
      0,
    );
    const now = Date.now();
    const graceMs = gracePeriodDays * 24 * 60 * 60 * 1000;
    const overdueAmount = obligations.reduce((sum, row) => {
      const overdueAfter = row.dueAt.getTime() + graceMs;
      return overdueAfter < now
        ? sum + Math.max(0, row.amountDue - row.amountPaid)
        : sum;
    }, 0);

    const paymentPendingAmount =
      obligations.reduce(
        (
          sum,
          row,
        ) =>
          row.status ===
          CommissionStatus.PAYMENT_PENDING
            ? sum +
              Math.max(
                0,
                row.amountDue -
                  row.amountPaid,
              )
            : sum,
        0,
      );

    const matchingRestricted =
      restrictMatchingWhenOverdue &&
      overdueAmount >= thresholdAmount &&
      overdueAmount > 0;

    return {
      success: true,
      data: {
        currency: 'UGX',
        outstandingAmount,
        overdueAmount,
        paymentPendingAmount,
        thresholdAmount,
        settlementDeadlineDays,
        gracePeriodDays,
        restrictMatchingWhenOverdue,
        matchingRestricted,
      },
    };
  }

  private async safeNotify(input: Parameters<NotificationService['create']>[0]) {
    try {
      await this.notificationService.create(input);
    } catch {
      // The authoritative finance mutation has already committed and must remain successful.
      this.logger.warn('A financeservice notification could not be created after the transaction committed.');
    }
  }

  private getSettlementDeadlineDays(
    rules: Prisma.JsonValue | null | undefined,
  ) {
    const raw =
      rules && typeof rules === 'object' && !Array.isArray(rules)
        ? rules as Record<string, unknown>
        : {};

    const configured =
      Number(raw.settlementDeadlineDays);

    if (
      Number.isInteger(configured) &&
      configured >= 1 &&
      configured <= 30
    ) {
      return configured;
    }

    // Compatibility fallback for policies activated before
    // financeSettlementRules existed.
    return COMMISSION_DUE_DAYS;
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
