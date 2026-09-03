import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CommissionStatus,
  LedgerDirection,
  LedgerEntryType,
  PhysicalPaymentStatus,
  Prisma,
  TransactionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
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

type Metadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class StaffFinanceService {
  constructor(
    private readonly prisma:
      PrismaService,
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
}
