// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
// CARETAKE_STAFF_PAYOUT_DESTINATION_VERIFICATION_V1
// CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
// CARETAKE_STAFF_PAYOUT_ELIGIBILITY_UI_V1_2
// CARETAKE_PAYOUT_CADENCE_PHASE_B_V1
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CaretakerPayoutCadence,
  CaretakerPayoutDestinationStatus,
  CaretakerPayoutMethodType,
  CommissionStatus,
  ContractSessionPayoutStatus,
  LedgerDirection,
  LedgerEntryType,
  NotificationType,
  PhysicalPaymentStatus,
  Prisma,
  TransactionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  NotificationService,
} from '../communications/notification.service';
import {
  LedgerAdjustmentDto,
} from './dto/ledger-adjustment.dto';
import {
  ResolvePaymentDisputeDto,
} from './dto/resolve-payment-dispute.dto';
import {
  UpdateCommissionObligationDto,
} from './dto/update-commission-obligation.dto';
import {
  VerifyTransactionDto,
} from './dto/verify-transaction.dto';

import {
  VerifyPayoutDestinationDto,
} from './dto/verify-payout-destination.dto';

import {
  RejectPayoutDestinationDto,
} from './dto/reject-payout-destination.dto';

import {
  ReleaseContractPayoutDto,
} from './dto/release-contract-payout.dto';

type Metadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class StaffFinanceService {
  constructor(
    private readonly prisma:
      PrismaService,

    private readonly notifications:
      NotificationService,
  ) {}

  async resolvePhysicalPaymentDispute(
    staffUserId: string,
    paymentId: string,
    dto: ResolvePaymentDisputeDto,
    metadata: Metadata,
  ) {
    const allowed = new Set<PhysicalPaymentStatus>([
      PhysicalPaymentStatus.CONFIRMED_RECEIVED,
      PhysicalPaymentStatus.PARTIALLY_CONFIRMED,
      PhysicalPaymentStatus.CANCELLED,
      PhysicalPaymentStatus.DISPUTED,
    ]);

    if (!allowed.has(dto.status)) {
      throw new BadRequestException(
        'Unsupported staff resolution status',
      );
    }

    const current =
      await this.prisma.physicalPaymentRecord.findUnique({
        where: {
          id:
            paymentId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Physical payment record not found',
      );
    }

    if (
      current.status !==
      PhysicalPaymentStatus.DISPUTED
    ) {
      throw new BadRequestException(
        'Only disputed physical payment records can be resolved here',
      );
    }

    const confirmed =
      dto.confirmedReceivedAmount ??
      current.confirmedReceivedAmount;

    if (
      confirmed < 0 ||
      confirmed >
        current.declaredAmount
    ) {
      throw new BadRequestException(
        'Confirmed amount must be between 0 and declared amount',
      );
    }

    const resolvedStatus =
      dto.status ===
      PhysicalPaymentStatus.CONFIRMED_RECEIVED
        ? PhysicalPaymentStatus.CONFIRMED_RECEIVED
        : dto.status ===
          PhysicalPaymentStatus.PARTIALLY_CONFIRMED
          ? PhysicalPaymentStatus.PARTIALLY_CONFIRMED
          : dto.status;

    const result =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          const updated =
            await tx.physicalPaymentRecord.update({
              where: {
                id:
                  paymentId,
              },
              data: {
                status:
                  resolvedStatus,
                confirmedReceivedAmount:
                  confirmed,
                caretakerConfirmedAt:
                  confirmed > 0
                    ? new Date()
                    : current.caretakerConfirmedAt,
                disputeReason:
                  dto.reason,
              },
            });

          if (
            current.contractBillingPeriodId
          ) {
            const period =
              await tx.contractBillingPeriod.findUnique({
                where: {
                  id:
                    current.contractBillingPeriodId,
                },
              });

            if (period) {
              const aggregate =
                await tx.physicalPaymentRecord.aggregate({
                  where: {
                    contractBillingPeriodId:
                      period.id,
                    status: {
                      not:
                        PhysicalPaymentStatus.CANCELLED,
                    },
                  },
                  _sum: {
                    confirmedReceivedAmount:
                      true,
                  },
                });

              const amountConfirmedReceived =
                aggregate._sum
                  .confirmedReceivedAmount ??
                0;

              await tx.contractBillingPeriod.update({
                where: {
                  id:
                    period.id,
                },
                data: {
                  amountConfirmedReceived,
                  outstandingAmount:
                    Math.max(
                      0,
                      period.amountDue -
                        amountConfirmedReceived,
                    ),
                },
              });
            }
          }

          await tx.auditLog.create({
            data: {
              actorId:
                staffUserId,
              action:
                'PHYSICAL_PAYMENT_DISPUTE_RESOLVED',
              entityType:
                'PhysicalPaymentRecord',
              entityId:
                paymentId,
              reason:
                dto.reason,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
              beforeValues: {
                status:
                  current.status,
                confirmedReceivedAmount:
                  current.confirmedReceivedAmount,
              } as Prisma.InputJsonValue,
              afterValues: {
                status:
                  updated.status,
                confirmedReceivedAmount:
                  updated.confirmedReceivedAmount,
              } as Prisma.InputJsonValue,
            },
          });

          return updated;
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

    return {
      success: true,
      data:
        result,
    };
  }

  async updateCommissionObligation(
    staffUserId: string,
    obligationId: string,
    dto: UpdateCommissionObligationDto,
    metadata: Metadata,
  ) {
    const current =
      await this.prisma.commissionObligation.findUnique({
        where: {
          id:
            obligationId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Commission obligation not found',
      );
    }

    const allowed = new Set<CommissionStatus>([
      CommissionStatus.DUE,
      CommissionStatus.OVERDUE,
      CommissionStatus.DISPUTED,
      CommissionStatus.WAIVED,
    ]);

    if (!allowed.has(dto.status)) {
      throw new BadRequestException(
        'Staff may only mark commission as due, overdue, disputed or waived',
      );
    }

    if (
      current.status ===
        CommissionStatus.PAID &&
      dto.status !==
        CommissionStatus.PAID
    ) {
      throw new BadRequestException(
        'Paid commission cannot be rewritten. Use an adjustment/reversal ledger entry instead.',
      );
    }

    const updated =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          const row =
            await tx.commissionObligation.update({
              where: {
                id:
                  obligationId,
              },
              data: {
                status:
                  dto.status,
              },
            });

          if (
            dto.status ===
              CommissionStatus.WAIVED &&
            current.status !==
              CommissionStatus.WAIVED
          ) {
            await tx.ledgerEntry.create({
              data: {
                entryType:
                  LedgerEntryType.ADJUSTMENT,
                direction:
                  LedgerDirection.CREDIT,
                currency:
                  current.currency,
                amount:
                  current.amountDue -
                  current.amountPaid,
                commissionObligationId:
                  current.id,
                description:
                  `Commission waived by staff: ${dto.reason ?? 'No reason provided'}`,
                createdById:
                  staffUserId,
              },
            });
          }

          await tx.auditLog.create({
            data: {
              actorId:
                staffUserId,
              action:
                'COMMISSION_OBLIGATION_STATUS_CHANGED',
              entityType:
                'CommissionObligation',
              entityId:
                obligationId,
              reason:
                dto.reason,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
              beforeValues: {
                status:
                  current.status,
              } as Prisma.InputJsonValue,
              afterValues: {
                status:
                  row.status,
              } as Prisma.InputJsonValue,
            },
          });

          return row;
        },
      );

    return {
      success: true,
      data:
        updated,
    };
  }

  async createLedgerAdjustment(
    staffUserId: string,
    dto: LedgerAdjustmentDto,
    metadata: Metadata,
  ) {
    const allowedEntryTypes = new Set<LedgerEntryType>([
  LedgerEntryType.ADJUSTMENT,
  LedgerEntryType.REVERSAL,
  LedgerEntryType.COMPENSATION,
  LedgerEntryType.REFUND,
  LedgerEntryType.CONTRACT_CREDIT,
]);

if (!allowedEntryTypes.has(dto.entryType)) {
  throw new BadRequestException(
    'Only adjustment/reversal/compensation/refund/contract-credit entries may be created manually',
  );
}

    if (
      dto.entryType ===
        LedgerEntryType.REVERSAL &&
      !dto.reversalOfEntryId
    ) {
      throw new BadRequestException(
        'reversalOfEntryId is required for a reversal',
      );
    }

    if (
      dto.reversalOfEntryId
    ) {
      const original =
        await this.prisma.ledgerEntry.findUnique({
          where: {
            id:
              dto.reversalOfEntryId,
          },
        });

      if (!original) {
        throw new NotFoundException(
          'Ledger entry to reverse was not found',
        );
      }

      const existingReversal =
        await this.prisma.ledgerEntry.findFirst({
          where: {
            reversalOfEntryId:
              original.id,
          },
          select: {
            id:
              true,
          },
        });

      if (existingReversal) {
        throw new BadRequestException(
          'Ledger entry has already been reversed',
        );
      }
    }

    const entry =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          const row =
            await tx.ledgerEntry.create({
              data: {
                entryType:
                  dto.entryType,
                direction:
                  dto.direction,
                currency:
                  'UGX',
                amount:
                  dto.amount,
                bookingId:
                  dto.bookingId,
                sessionId:
                  dto.sessionId,
                contractId:
                  dto.contractId,
                physicalPaymentId:
                  dto.physicalPaymentId,
                commissionObligationId:
                  dto.commissionObligationId,
                paymentTransactionId:
                  dto.paymentTransactionId,
                reversalOfEntryId:
                  dto.reversalOfEntryId,
                description:
                  dto.description.trim(),
                createdById:
                  staffUserId,
              },
            });

          await tx.auditLog.create({
            data: {
              actorId:
                staffUserId,
              action:
                dto.entryType ===
                LedgerEntryType.REVERSAL
                  ? 'LEDGER_REVERSAL_CREATED'
                  : 'LEDGER_ADJUSTMENT_CREATED',
              entityType:
                'LedgerEntry',
              entityId:
                row.id,
              reason:
                dto.description,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
              afterValues: {
                entryType:
                  row.entryType,
                direction:
                  row.direction,
                amount:
                  row.amount,
                reversalOfEntryId:
                  row.reversalOfEntryId,
              } as Prisma.InputJsonValue,
            },
          });

          return row;
        },
      );

    return {
      success: true,
      data:
        entry,
    };
  }

  async flagTransactionForVerification(
    staffUserId: string,
    transactionId: string,
    dto: VerifyTransactionDto,
    metadata: Metadata,
  ) {
    const current =
      await this.prisma.paymentTransaction.findUnique({
        where: {
          id:
            transactionId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Payment transaction not found',
      );
    }

    if (
      current.status ===
      TransactionStatus.SUCCESSFUL
    ) {
      throw new BadRequestException(
        'Successful transaction cannot be moved back to verification',
      );
    }

    const updated =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          const row =
            await tx.paymentTransaction.update({
              where: {
                id:
                  transactionId,
              },
              data: {
                status:
                  TransactionStatus.PENDING_VERIFICATION,
              },
            });

          await tx.auditLog.create({
            data: {
              actorId:
                staffUserId,
              action:
                'PAYMENT_TRANSACTION_FLAGGED_FOR_VERIFICATION',
              entityType:
                'PaymentTransaction',
              entityId:
                transactionId,
              reason:
                dto.reason,
              ipAddress:
                metadata.ipAddress,
              userAgent:
                metadata.userAgent,
              beforeValues: {
                status:
                  current.status,
              } as Prisma.InputJsonValue,
              afterValues: {
                status:
                  row.status,
              } as Prisma.InputJsonValue,
            },
          });

          return row;
        },
      );

    return {
      success: true,
      data:
        updated,
    };
  }

  async listPendingPayoutDestinations() {
    const rows =
      await this.prisma
        .caretakerPayoutDestination
        .findMany({
          where: {
            status:
              CaretakerPayoutDestinationStatus
                .PENDING_VERIFICATION,
          },

          include: {
            caretaker: {
              select: {
                id: true,
                publicCode: true,

                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    phone: true,
                    email: true,
                  },
                },
              },
            },
          },

          orderBy: {
            createdAt:
              'asc',
          },
        });

    return {
      success:
        true,

      data:
        rows,
    };
  }

  async verifyPayoutDestination(
    staffUserId: string,
    destinationId: string,
    dto:
      VerifyPayoutDestinationDto,
    metadata: Metadata,
  ) {
    const current =
      await this.prisma
        .caretakerPayoutDestination
        .findUnique({
          where: {
            id:
              destinationId,
          },
        });

    if (!current) {
      throw new NotFoundException(
        'Payout destination not found',
      );
    }

    if (
      current.status ===
      CaretakerPayoutDestinationStatus.DISABLED
    ) {
      throw new BadRequestException(
        'A disabled payout destination cannot be verified',
      );
    }

    /*
     * CARETAKE_STAFF_PAYOUT_DESTINATION_VERIFICATION_V1
     *
     * Verification is the final safety boundary before a payout
     * destination can be snapshotted onto a staff-released movement.
     */
    if (
      current.type ===
      CaretakerPayoutMethodType.BANK
    ) {
      if (
        !current.bankName?.trim() ||
        !current.bankCode?.trim() ||
        !current.bankBranchCode?.trim() ||
        !current.bankAccountNumber?.trim() ||
        !current.bankAccountName?.trim()
      ) {
        throw new BadRequestException({
          code:
            'BANK_PAYOUT_DESTINATION_INCOMPLETE',

          message:
            'Bank payout verification requires bank name, bank code, branch code, account number and account name.',
        });
      }
    } else if (
      current.type ===
      CaretakerPayoutMethodType.MOBILE_MONEY
    ) {
      if (
        !current.mobileMoneyProvider ||
        !current.mobileMoneyNumber?.trim() ||
        !current.mobileMoneyName?.trim()
      ) {
        throw new BadRequestException({
          code:
            'MOBILE_MONEY_PAYOUT_DESTINATION_INCOMPLETE',

          message:
            'Mobile Money payout verification requires provider, number and registered account name.',
        });
      }
    } else {
      throw new BadRequestException({
        code:
          'PAYOUT_DESTINATION_TYPE_UNSUPPORTED',

        message:
          'This payout destination type cannot be verified.',
      });
    }

    if (
      current.status ===
      CaretakerPayoutDestinationStatus.ACTIVE
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          current,
      };
    }

    if (
      current.status ===
      CaretakerPayoutDestinationStatus.REJECTED
    ) {
      throw new BadRequestException({
        code:
          'PAYOUT_DESTINATION_REJECTED',

        message:
          'A rejected payout destination must be edited and resubmitted before it can be verified.',
      });
    }

    const now =
      new Date();

    const updated =
      await this.prisma.$transaction(
        async tx => {
          /*
           * Only one active/default destination should be used
           * for future payouts.
           */
          await tx
            .caretakerPayoutDestination
            .updateMany({
              where: {
                caretakerId:
                  current.caretakerId,

                id: {
                  not:
                    current.id,
                },

                status:
                  CaretakerPayoutDestinationStatus.ACTIVE,
              },

              data: {
                status:
                  CaretakerPayoutDestinationStatus.DISABLED,

                isDefault:
                  false,

                disabledAt:
                  now,
              },
            });

          const row =
            await tx
              .caretakerPayoutDestination
              .update({
                where: {
                  id:
                    current.id,
                },

                data: {
                  status:
                    CaretakerPayoutDestinationStatus.ACTIVE,

                  isDefault:
                    true,

                  verifiedAt:
                    now,

                  rejectedAt:
                    null,

                  rejectionReason:
                    null,

                  disabledAt:
                    null,
                },
              });

          await tx.auditLog.create({
            data: {
              actorId:
                staffUserId,

              action:
                'CARETAKER_PAYOUT_DESTINATION_VERIFIED',

              entityType:
                'CaretakerPayoutDestination',

              entityId:
                current.id,

              reason:
                dto.notes?.trim() ||
                'Payout destination verified',

              ipAddress:
                metadata.ipAddress,

              userAgent:
                metadata.userAgent,

              beforeValues: {
                status:
                  current.status,

                isDefault:
                  current.isDefault,
              } as Prisma.InputJsonValue,

              afterValues: {
                status:
                  row.status,

                isDefault:
                  row.isDefault,

                verifiedAt:
                  row.verifiedAt?.toISOString() ??
                  null,
              } as Prisma.InputJsonValue,
            },
          });

          return row;
        },
      );

    await this.notifyCaretakerFinance({
      caretakerId:
        current.caretakerId,

      referenceType:
        'PAYOUT_DESTINATION_VERIFIED',

      referenceId:
        current.id,

      title:
        'Payout method verified',

      body:
        'CareTake verified your payout method. Eligible contract payouts can now be sent to it.',

      event:
        'PAYOUT_DESTINATION_VERIFIED',
    });

    return {
      success:
        true,

      data:
        updated,
    };
  }

  /*
   * CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
   */
  async rejectPayoutDestination(
    staffUserId:
      string,

    destinationId:
      string,

    dto:
      RejectPayoutDestinationDto,

    metadata:
      Metadata,
  ) {
    const reason =
      dto.reason
        ?.trim();

    if (
      !reason ||
      reason.length <
        3
    ) {
      throw new BadRequestException({
        code:
          'PAYOUT_DESTINATION_REJECTION_REASON_REQUIRED',

        message:
          'A rejection reason of at least 3 characters is required.',
      });
    }

    const current =
      await this.prisma
        .caretakerPayoutDestination
        .findUnique({
          where: {
            id:
              destinationId,
          },
        });

    if (!current) {
      throw new NotFoundException(
        'Payout destination not found',
      );
    }

    if (
      current.status !==
      CaretakerPayoutDestinationStatus.PENDING_VERIFICATION
    ) {
      throw new BadRequestException({
        code:
          'PAYOUT_DESTINATION_NOT_PENDING_VERIFICATION',

        message:
          'Only a payout destination awaiting verification can be rejected.',
      });
    }

    const now =
      new Date();

    const updated =
      await this.prisma
        .$transaction(
          async tx => {
            const claimed =
              await tx
                .caretakerPayoutDestination
                .updateMany({
                  where: {
                    id:
                      current.id,

                    status:
                      CaretakerPayoutDestinationStatus.PENDING_VERIFICATION,
                  },

                  data: {
                    status:
                      CaretakerPayoutDestinationStatus.REJECTED,

                    verifiedAt:
                      null,

                    rejectedAt:
                      now,

                    rejectionReason:
                      reason,

                    disabledAt:
                      null,
                  },
                });

            if (
              claimed.count !==
              1
            ) {
              throw new BadRequestException(
                'This payout destination changed before it could be rejected. Refresh and try again.',
              );
            }

            const row =
              await tx
                .caretakerPayoutDestination
                .findUniqueOrThrow({
                  where: {
                    id:
                      current.id,
                  },
                });

            await tx.auditLog.create({
              data: {
                actorId:
                  staffUserId,

                action:
                  'CARETAKER_PAYOUT_DESTINATION_REJECTED',

                entityType:
                  'CaretakerPayoutDestination',

                entityId:
                  current.id,

                reason,

                ipAddress:
                  metadata.ipAddress,

                userAgent:
                  metadata.userAgent,

                beforeValues: {
                  status:
                    current.status,

                  isDefault:
                    current.isDefault,
                } as Prisma.InputJsonValue,

                afterValues: {
                  status:
                    row.status,

                  isDefault:
                    row.isDefault,

                  rejectedAt:
                    row.rejectedAt
                      ?.toISOString() ??
                    null,

                  rejectionReason:
                    row.rejectionReason,
                } as Prisma.InputJsonValue,
              },
            });

            return row;
          },
        );

    await this.notifyCaretakerFinance({
      caretakerId:
        current.caretakerId,

      referenceType:
        `PAYOUT_DESTINATION_REJECTED:${updated.updatedAt.toISOString()}`,

      referenceId:
        current.id,

      title:
        'Payout method needs correction',

      body:
        reason,

      event:
        'PAYOUT_DESTINATION_REJECTED',

      actionRequired:
        true,
    });

    return {
      success:
        true,

      message:
        'Payout destination rejected. The caretaker can edit and resubmit it.',

      data:
        updated,
    };
  }

  /*
   * CARETAKE_STAFF_PAYOUT_ELIGIBILITY_UI_V1_2
   *
   * Staff list metadata only. The release endpoint remains authoritative.
   */
  private contractPayoutReleaseEligibility(
    status:
      ContractSessionPayoutStatus,

    earnedAt:
      Date | null,

    payoutCadence:
      CaretakerPayoutCadence,
  ) {
    if (
      status !==
      ContractSessionPayoutStatus.EARNED
    ) {
      return {
        releaseEligible:
          false,

        releaseEligibleAt:
          null as Date | null,
      };
    }

    if (
      payoutCadence ===
      CaretakerPayoutCadence.AFTER_EACH_SESSION
    ) {
      return {
        releaseEligible:
          true,

        releaseEligibleAt:
          earnedAt,
      };
    }

    if (!earnedAt) {
      return {
        releaseEligible:
          false,

        releaseEligibleAt:
          null as Date | null,
      };
    }

    const kampalaEarned =
      new Date(
        earnedAt.getTime() +
        3 * 60 * 60 * 1000,
      );

    const weekday =
      kampalaEarned.getUTCDay();

    const daysUntilNextMonday =
      weekday === 0
        ? 1
        : 8 - weekday;

    const nextMondayKampala =
      new Date(
        Date.UTC(
          kampalaEarned.getUTCFullYear(),
          kampalaEarned.getUTCMonth(),
          kampalaEarned.getUTCDate() +
            daysUntilNextMonday,
          0,
          0,
          0,
          0,
        ),
      );

    const releaseEligibleAt =
      new Date(
        nextMondayKampala.getTime() -
        3 * 60 * 60 * 1000,
      );

    return {
      releaseEligible:
        Date.now() >=
        releaseEligibleAt.getTime(),

      releaseEligibleAt,
    };
  }

  async listContractPayouts() {
    const rows =
      await this.prisma
        .contractSessionPayout
        .findMany({
          include: {
            supplements: {
              orderBy: {
                createdAt:
                  'asc',
              },
            },

            caretaker: {
              select: {
                id: true,
                publicCode: true,
                payoutCadence: true,

                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    phone: true,
                    email: true,
                  },
                },

                payoutDestinations: {
                  where: {
                    isDefault:
                      true,

                    status:
                      CaretakerPayoutDestinationStatus.ACTIVE,
                  },

                  orderBy: {
                    updatedAt:
                      'desc',
                  },

                  take:
                    1,
                },
              },
            },

            contract: {
              select: {
                id: true,
                publicCode: true,
                serviceType: true,
              },
            },

            contractSession: {
              select: {
                id: true,
                serviceDate: true,
                scheduledStartAt: true,
                scheduledEndAt: true,
                isReliefCaretaker: true,
              },
            },
          },

          orderBy: [
            {
              earnedAt:
                'desc',
            },

            {
              createdAt:
                'desc',
            },
          ],
        });

    const data =
      rows.map(
        row => {
          const payoutCadence =
            row.caretaker
              .payoutCadence;

          const eligibility =
            this.contractPayoutReleaseEligibility(
              row.status,
              row.earnedAt,
              payoutCadence,
            );

          return {
            ...row,

            payoutCadence,

            ...eligibility,

            supplements:
              row.supplements.map(
                supplement => ({
                  ...supplement,

                  ...this.contractPayoutReleaseEligibility(
                    supplement.status,
                    supplement.earnedAt,
                    payoutCadence,
                  ),
                }),
              ),
          };
        },
      );

    return {
      success:
        true,

      data,
    };
  }

  async releaseContractPayout(
    staffUserId: string,
    payoutId: string,
    dto:
      ReleaseContractPayoutDto,
    metadata: Metadata,
  ) {
    const current =
      await this.prisma
        .contractSessionPayout
        .findUnique({
          where: {
            id:
              payoutId,
          },

          include: {
            caretaker: {
              include: {
                payoutDestinations: {
                  where: {
                    isDefault:
                      true,

                    status:
                      CaretakerPayoutDestinationStatus.ACTIVE,
                  },

                  orderBy: {
                    updatedAt:
                      'desc',
                  },

                  take:
                    1,
                },
              },
            },
          },
        });

    if (!current) {
      throw new NotFoundException(
        'Contract payout not found',
      );
    }

    if (
      current.status ===
      ContractSessionPayoutStatus.PAID
    ) {
      throw new BadRequestException(
        'This payout is already paid',
      );
    }

    if (
      current.status ===
      ContractSessionPayoutStatus.PROCESSING
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          current,
      };
    }

    if (
      current.status !==
      ContractSessionPayoutStatus.EARNED
    ) {
      throw new BadRequestException(
        'Only earned contract payouts can be released',
      );
    }

    /*
     * CARETAKE_PAYOUT_CADENCE_PHASE_B_V1
     *
     * AFTER_EACH_SESSION:
     *   an EARNED movement is immediately eligible for staff release.
     *
     * WEEKLY:
     *   the movement becomes eligible at Monday 00:00 Kampala after
     *   the week in which it was earned.
     *
     * This is only an eligibility gate. Existing PROCESSING/PAID
     * transfer safety and provider reconciliation remain unchanged.
     */
    if (
      current.caretaker
        .payoutCadence ===
      CaretakerPayoutCadence.WEEKLY
    ) {
      if (
        !current.earnedAt
      ) {
        throw new BadRequestException({
          code:
            'CONTRACT_PAYOUT_EARNED_AT_MISSING',

          message:
            'This earned contract payout is missing its earned timestamp.',
        });
      }

      const kampalaEarned =
        new Date(
          current.earnedAt.getTime() +
          3 * 60 * 60 * 1000,
        );

      const weekday =
        kampalaEarned.getUTCDay();

      const daysUntilNextMonday =
        weekday === 0
          ? 1
          : 8 - weekday;

      const nextMondayKampala =
        new Date(
          Date.UTC(
            kampalaEarned.getUTCFullYear(),
            kampalaEarned.getUTCMonth(),
            kampalaEarned.getUTCDate() +
              daysUntilNextMonday,
            0,
            0,
            0,
            0,
          ),
        );

      const eligibleAt =
        new Date(
          nextMondayKampala.getTime() -
          3 * 60 * 60 * 1000,
        );

      if (
        Date.now() <
        eligibleAt.getTime()
      ) {
        throw new BadRequestException({
          code:
            'CONTRACT_PAYOUT_NOT_YET_ELIGIBLE',

          message:
            'This caretaker uses weekly payouts. The payout is not yet eligible for release.',

          eligibleAt:
            eligibleAt.toISOString(),
        });
      }
    }

    const destination =
      current.caretaker
        .payoutDestinations[0];

    if (!destination) {
      throw new BadRequestException({
        code:
          'CARETAKER_PAYOUT_DESTINATION_NOT_VERIFIED',

        message:
          'The caretaker does not have an active verified payout destination.',
      });
    }

    const now =
      new Date();

    const updated =
      await this.prisma.$transaction(
        async tx => {
          const result =
            await tx
              .contractSessionPayout
              .updateMany({
                where: {
                  id:
                    current.id,

                  status:
                    ContractSessionPayoutStatus.EARNED,
                },

                data: {
                  status:
                    ContractSessionPayoutStatus.PROCESSING,

                  payoutDestinationSnapshot: {
                    id:
                      destination.id,

                    type:
                      destination.type,

                    currency:
                      destination.currency,

                    mobileMoneyProvider:
                      destination.mobileMoneyProvider,

                    mobileMoneyNumber:
                      destination.mobileMoneyNumber,

                    mobileMoneyName:
                      destination.mobileMoneyName,

                    bankName:
                      destination.bankName,

                    bankCode:
                      destination.bankCode,

                    bankBranchCode:
                      destination.bankBranchCode,

                    bankAccountNumber:
                      destination.bankAccountNumber,

                    bankAccountName:
                      destination.bankAccountName,

                    verifiedAt:
                      destination.verifiedAt
                        ?.toISOString() ??
                      null,
                  } as Prisma.InputJsonValue,

                  transferClaimedAt:
                    null,

                  lastReconciledAt:
                    null,

                  processingAt:
                    now,

                  failedAt:
                    null,

                  failureReason:
                    null,

                  heldAt:
                    null,

                  holdReason:
                    null,
                },
              });

          if (
            result.count !==
            1
          ) {
            throw new BadRequestException(
              'This payout changed before it could be released. Refresh and try again.',
            );
          }

          const row =
            await tx
              .contractSessionPayout
              .findUniqueOrThrow({
                where: {
                  id:
                    current.id,
                },
              });

          await tx.auditLog.create({
            data: {
              actorId:
                staffUserId,

              action:
                'CONTRACT_SESSION_PAYOUT_RELEASED',

              entityType:
                'ContractSessionPayout',

              entityId:
                current.id,

              reason:
                dto.notes?.trim() ||
                'Payout approved for provider processing',

              ipAddress:
                metadata.ipAddress,

              userAgent:
                metadata.userAgent,

              beforeValues: {
                status:
                  current.status,
              } as Prisma.InputJsonValue,

              afterValues: {
                status:
                  row.status,

                processingAt:
                  row.processingAt?.toISOString() ??
                  null,

                payoutDestinationId:
                  destination.id,

                payoutDestinationType:
                  destination.type,
              } as Prisma.InputJsonValue,
            },
          });

          return row;
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

    await this.notifyCaretakerFinance({
      caretakerId:
        current.caretakerId,

      referenceType:
        'CONTRACT_PAYOUT_PROCESSING',

      referenceId:
        current.id,

      title:
        'Contract payout processing',

      body:
        'CareTake approved this earned contract payout for provider processing.',

      event:
        'CONTRACT_PAYOUT_PROCESSING',
    });

    return {
      success:
        true,

      message:
        'Contract payout approved for provider processing.',

      data:
        updated,
    };
  }

  async releaseContractPayoutSupplement(
    staffUserId:
      string,

    supplementId:
      string,

    dto:
      ReleaseContractPayoutDto,

    metadata:
      Metadata,
  ) {
    const current =
      await this.prisma
        .contractPayoutSupplement
        .findUnique({
          where: {
            id:
              supplementId,
          },

          include: {
            payout: {
              include: {
                caretaker: {
                  include: {
                    payoutDestinations: {
                      where: {
                        isDefault:
                          true,

                        status:
                          CaretakerPayoutDestinationStatus.ACTIVE,
                      },

                      orderBy: {
                        updatedAt:
                          'desc',
                      },

                      take:
                        1,
                    },
                  },
                },
              },
            },
          },
        });

    if (!current) {
      throw new NotFoundException(
        'Contract payout supplement not found',
      );
    }

    if (
      current.status ===
      ContractSessionPayoutStatus.PAID
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          current,
      };
    }

    if (
      current.status ===
      ContractSessionPayoutStatus.PROCESSING
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          current,
      };
    }

    if (
      current.status !==
      ContractSessionPayoutStatus.EARNED
    ) {
      throw new BadRequestException(
        'Only an earned supplemental payout can be released',
      );
    }

    /*
     * CARETAKE_PAYOUT_CADENCE_PHASE_B_V1
     *
     * Supplemental money follows the same caretaker payout cadence
     * as the base contract-session payout.
     */
    if (
      current.payout
        .caretaker
        .payoutCadence ===
      CaretakerPayoutCadence.WEEKLY
    ) {
      if (
        !current.earnedAt
      ) {
        throw new BadRequestException({
          code:
            'CONTRACT_PAYOUT_SUPPLEMENT_EARNED_AT_MISSING',

          message:
            'This earned supplemental payout is missing its earned timestamp.',
        });
      }

      const kampalaEarned =
        new Date(
          current.earnedAt.getTime() +
          3 * 60 * 60 * 1000,
        );

      const weekday =
        kampalaEarned.getUTCDay();

      const daysUntilNextMonday =
        weekday === 0
          ? 1
          : 8 - weekday;

      const nextMondayKampala =
        new Date(
          Date.UTC(
            kampalaEarned.getUTCFullYear(),
            kampalaEarned.getUTCMonth(),
            kampalaEarned.getUTCDate() +
              daysUntilNextMonday,
            0,
            0,
            0,
            0,
          ),
        );

      const eligibleAt =
        new Date(
          nextMondayKampala.getTime() -
          3 * 60 * 60 * 1000,
        );

      if (
        Date.now() <
        eligibleAt.getTime()
      ) {
        throw new BadRequestException({
          code:
            'CONTRACT_PAYOUT_NOT_YET_ELIGIBLE',

          message:
            'This caretaker uses weekly payouts. The supplemental payout is not yet eligible for release.',

          eligibleAt:
            eligibleAt.toISOString(),
        });
      }
    }

    const destination =
      current.payout
        .caretaker
        .payoutDestinations[0];

    if (!destination) {
      throw new BadRequestException({
        code:
          'CARETAKER_PAYOUT_DESTINATION_NOT_VERIFIED',

        message:
          'The caretaker does not have an active verified payout destination.',
      });
    }

    const now =
      new Date();

    const result =
      await this.prisma
        .$transaction(
          async tx => {
            const claimed =
              await tx
                .contractPayoutSupplement
                .updateMany({
                  where: {
                    id:
                      current.id,

                    status:
                      ContractSessionPayoutStatus.EARNED,
                  },

                  data: {
                    status:
                      ContractSessionPayoutStatus.PROCESSING,

                    processingAt:
                      now,

                    failedAt:
                      null,

                    failureReason:
                      null,

                    heldAt:
                      null,

                    holdReason:
                      null,

                    transferClaimedAt:
                      null,

                    lastReconciledAt:
                      null,

                    payoutDestinationSnapshot: {
                      id:
                        destination.id,

                      type:
                        destination.type,

                      currency:
                        destination.currency,

                      mobileMoneyProvider:
                        destination.mobileMoneyProvider,

                      mobileMoneyNumber:
                        destination.mobileMoneyNumber,

                      mobileMoneyName:
                        destination.mobileMoneyName,

                      bankName:
                        destination.bankName,

                      bankCode:
                        destination.bankCode,

                      bankBranchCode:
                        destination.bankBranchCode,

                      bankAccountNumber:
                        destination.bankAccountNumber,

                      bankAccountName:
                        destination.bankAccountName,

                      verifiedAt:
                        destination.verifiedAt
                          ?.toISOString() ??
                        null,
                    } as Prisma.InputJsonValue,
                  },
                });

            if (
              claimed.count !==
              1
            ) {
              throw new BadRequestException(
                'This supplemental payout changed before it could be released. Refresh and try again.',
              );
            }

            const updated =
              await tx
                .contractPayoutSupplement
                .findUniqueOrThrow({
                  where: {
                    id:
                      current.id,
                  },
                });

            await tx
              .auditLog
              .create({
                data: {
                  actorId:
                    staffUserId,

                  action:
                    'CONTRACT_PAYOUT_SUPPLEMENT_RELEASED',

                  entityType:
                    'ContractPayoutSupplement',

                  entityId:
                    current.id,

                  reason:
                    dto.notes?.trim() ||
                    'Supplemental payout approved for provider processing',

                  ipAddress:
                    metadata.ipAddress,

                  userAgent:
                    metadata.userAgent,

                  beforeValues: {
                    status:
                      current.status,
                  } as Prisma.InputJsonValue,

                  afterValues: {
                    status:
                      updated.status,

                    processingAt:
                      updated.processingAt
                        ?.toISOString() ??
                      null,

                    payoutDestinationId:
                      destination.id,

                    payoutDestinationType:
                      destination.type,
                  } as Prisma.InputJsonValue,
                },
              });

            return updated;
          },
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel.Serializable,
          },
        );

    await this.notifyCaretakerFinance({
      caretakerId:
        current.payout
          .caretaker
          .id,

      referenceType:
        'CONTRACT_PAYOUT_PROCESSING',

      referenceId:
        current.id,

      title:
        'Supplemental payout processing',

      body:
        'CareTake approved this supplemental contract payout for provider processing.',

      event:
        'CONTRACT_PAYOUT_PROCESSING',
    });

    return {
      success:
        true,

      message:
        'Supplemental payout approved for provider processing.',

      data:
        result,
    };
  }

  private async notifyCaretakerFinance(input: {
    caretakerId:
      string;

    referenceType:
      string;

    referenceId:
      string;

    title:
      string;

    body:
      string;

    event:
      string;

    actionRequired?:
      boolean;
  }) {
    try {
      const caretaker =
        await this.prisma
          .caretakerProfile
          .findUnique({
            where: {
              id:
                input.caretakerId,
            },

            select: {
              userId:
                true,
            },
          });

      if (!caretaker?.userId) {
        return;
      }

      const existing =
        await this.prisma
          .notification
          .findFirst({
            where: {
              userId:
                caretaker.userId,

              type:
                NotificationType.SYSTEM,

              referenceType:
                input.referenceType,

              referenceId:
                input.referenceId,
            },

            select: {
              id:
                true,
            },
          });

      if (existing) {
        return;
      }

      await this.notifications
        .create({
          userId:
            caretaker.userId,

          type:
            NotificationType.SYSTEM,

          title:
            input.title,

          body:
            input.body,

          data: {
            event:
              input.event,
          },

          referenceType:
            input.referenceType,

          referenceId:
            input.referenceId,

          actionRequired:
            input.actionRequired ??
            false,
        });
    } catch {
      /*
       * Finance state is authoritative. Notification delivery must
       * not make a successful staff finance action fail.
       */
    }
  }

}
