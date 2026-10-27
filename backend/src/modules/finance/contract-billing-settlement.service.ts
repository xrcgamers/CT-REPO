import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ContractBillingPeriodStatus,
  TransactionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

@Injectable()
export class ContractBillingSettlementService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async confirmSuccessfulPayment(
    contractClientPaymentId: string,
    providerData?: {
      providerTransactionId?: string | null;
      providerReference?: string | null;
      providerPayload?: unknown;
    },
  ) {
    const existing =
      await this.prisma.contractClientPayment.findUnique({
        where: {
          id:
            contractClientPaymentId,
        },
      });

    if (!existing) {
      throw new NotFoundException(
        'Contract client payment not found',
      );
    }

    if (
      !existing.contractBillingPeriodId
    ) {
      throw new BadRequestException(
        'This contract payment is not linked to a billing period',
      );
    }

    const existingPeriod =
      await this.prisma.contractBillingPeriod.findUnique({
        where: {
          id:
            existing.contractBillingPeriodId,
        },
      });

    if (!existingPeriod) {
      throw new NotFoundException(
        'Contract billing period not found',
      );
    }

    if (
      existing.status ===
      TransactionStatus.SUCCESSFUL
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data: {
          payment:
            existing,

          billingPeriod:
            existingPeriod,
        },
      };
    }

    const now =
      new Date();

    const result =
      await this.prisma.$transaction(
        async tx => {
          const payment =
            await tx.contractClientPayment.findUnique({
              where: {
                id:
                  existing.id,
              },
            });

          if (!payment) {
            throw new NotFoundException(
              'Contract billing payment not found',
            );
          }

          if (
            !payment.contractBillingPeriodId
          ) {
            throw new BadRequestException(
              'Contract payment has no billing period',
            );
          }

          const currentPeriod =
            await tx.contractBillingPeriod.findUnique({
              where: {
                id:
                  payment.contractBillingPeriodId,
              },
            });

          if (!currentPeriod) {
            throw new NotFoundException(
              'Contract billing period not found',
            );
          }

          if (
            payment.status ===
            TransactionStatus.SUCCESSFUL
          ) {
            return {
              payment,
              billingPeriod:
                currentPeriod,

              idempotent:
                true,
            };
          }

          if (
            currentPeriod.status ===
            ContractBillingPeriodStatus.OPEN
          ) {
            throw new BadRequestException(
              'This contract billing period is not ready for payment',
            );
          }

          const outstanding =
            Math.max(
              0,
              currentPeriod.amountDue -
                currentPeriod.amountConfirmedReceived,
            );

          if (
            outstanding <=
            0
          ) {
            throw new BadRequestException(
              'This contract billing period is already paid',
            );
          }

          if (
            payment.amount >
            outstanding
          ) {
            throw new BadRequestException(
              'Verified contract payment exceeds the outstanding billing-period balance',
            );
          }

          const newConfirmed =
            currentPeriod.amountConfirmedReceived +
            payment.amount;

          const newOutstanding =
            Math.max(
              0,
              currentPeriod.amountDue -
                newConfirmed,
            );

          const updatedPeriod =
            await tx.contractBillingPeriod.update({
              where: {
                id:
                  currentPeriod.id,
              },

              data: {
                amountConfirmedReceived:
                  newConfirmed,

                outstandingAmount:
                  newOutstanding,

                status:
                  newOutstanding ===
                  0
                    ? ContractBillingPeriodStatus.PAID
                    : ContractBillingPeriodStatus.PARTIALLY_PAID,
              },
            });

          const updatedPayment =
            await tx.contractClientPayment.update({
              where: {
                id:
                  payment.id,
              },

              data: {
                status:
                  TransactionStatus.SUCCESSFUL,

                verifiedAt:
                  now,

                completedAt:
                  now,

                ...(providerData
                  ?.providerTransactionId
                  ? {
                      providerTransactionId:
                        providerData.providerTransactionId,
                    }
                  : {}),

                ...(providerData
                  ?.providerReference
                  ? {
                      providerReference:
                        providerData.providerReference,
                    }
                  : {}),

                ...(providerData
                  ?.providerPayload !==
                  undefined
                  ? {
                      providerPayload:
                        providerData.providerPayload as any,
                    }
                  : {}),
              },
            });

          return {
            payment:
              updatedPayment,

            billingPeriod:
              updatedPeriod,

            idempotent:
              false,
          };
        },
      );

    return {
      success:
        true,

      idempotent:
        result.idempotent,

      data:
        result,
    };
  }
}
