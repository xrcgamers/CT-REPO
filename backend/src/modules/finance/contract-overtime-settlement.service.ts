import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ContractOvertimeChargeStatus,
  TransactionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  ContractSessionPayoutService,
} from './contract-session-payout.service';

@Injectable()
export class ContractOvertimeSettlementService {
  constructor(
    private readonly prisma:
      PrismaService,

    private readonly payouts:
      ContractSessionPayoutService,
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

        include: {
          overtimeCharge: {
            include: {
              contractSession:
                true,
            },
          },
        },
      });

    if (!existing) {
      throw new NotFoundException(
        'Contract client payment not found',
      );
    }

    if (
      !existing.overtimeChargeId ||
      !existing.overtimeCharge
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OVERTIME_PAYMENT_REQUIRED',

        message:
          'This payment is not linked to a contract overtime charge.',
      });
    }

    const charge =
      existing.overtimeCharge;

    if (
      existing.amount !==
      charge.amountDue
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OVERTIME_PAYMENT_AMOUNT_MISMATCH',

        message:
          'The payment amount does not match the contract overtime amount due.',
      });
    }

    /*
     * Already settled:
     *
     * payment callbacks/webhooks are allowed to arrive more than once.
     */
    if (
      existing.status ===
        TransactionStatus.SUCCESSFUL &&
      charge.status ===
        ContractOvertimeChargeStatus.PAID &&
      charge.amountPaid >=
        charge.amountDue
    ) {
      await this.payouts.reconcile(
        charge.contractSessionId,
      );

      return {
        success:
          true,

        idempotent:
          true,

        data: {
          payment:
            existing,

          overtimeCharge:
            charge,
        },
      };
    }

    const now =
      new Date();

    const result =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          /*
           * Re-read inside the transaction so concurrent webhook
           * deliveries cannot settle the same payment twice.
           */
          const payment =
            await tx.contractClientPayment.findUnique({
              where: {
                id:
                  contractClientPaymentId,
              },

              include: {
                overtimeCharge:
                  true,
              },
            });

          if (
            !payment ||
            !payment.overtimeCharge
          ) {
            throw new NotFoundException(
              'Contract overtime payment not found',
            );
          }

          const currentCharge =
            payment.overtimeCharge;

          if (
            payment.status ===
              TransactionStatus.SUCCESSFUL &&
            currentCharge.status ===
              ContractOvertimeChargeStatus.PAID
          ) {
            return {
              payment,
              overtimeCharge:
                currentCharge,

              idempotent:
                true,
            };
          }

          if (
            payment.amount !==
            currentCharge.amountDue
          ) {
            throw new BadRequestException({
              code:
                'CONTRACT_OVERTIME_PAYMENT_AMOUNT_MISMATCH',

              message:
                'Verified payment does not match the overtime amount due.',
            });
          }

          const updatedPayment =
            await tx.contractClientPayment.update({
              where: {
                id:
                  payment.id,
              },

              data: {
                status:
                  TransactionStatus.SUCCESSFUL,

                completedAt:
                  now,

                verifiedAt:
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

          const updatedCharge =
            await tx.contractOvertimeCharge.update({
              where: {
                id:
                  currentCharge.id,
              },

              data: {
                amountPaid:
                  currentCharge.amountDue,

                status:
                  ContractOvertimeChargeStatus.PAID,

                paidAt:
                  now,
              },
            });

          return {
            payment:
              updatedPayment,

            overtimeCharge:
              updatedCharge,

            idempotent:
              false,
          };
        },
      );

    /*
     * Important:
     *
     * Settlement has already committed.
     * Payout reconciliation happens afterwards so a payout-side
     * error cannot undo a successful client payment.
     */
    await this.payouts.reconcile(
      charge.contractSessionId,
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

  async markPaymentFailed(
    contractClientPaymentId: string,
    providerPayload?: unknown,
  ) {
    const payment =
      await this.prisma.contractClientPayment.findUnique({
        where: {
          id:
            contractClientPaymentId,
        },
      });

    if (!payment) {
      throw new NotFoundException(
        'Contract client payment not found',
      );
    }

    /*
     * Never downgrade a verified successful payment.
     */
    if (
      payment.status ===
      TransactionStatus.SUCCESSFUL
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          payment,
      };
    }

    const updated =
      await this.prisma.contractClientPayment.update({
        where: {
          id:
            payment.id,
        },

        data: {
          status:
            TransactionStatus.FAILED,

          failedAt:
            new Date(),

          ...(providerPayload !==
          undefined
            ? {
                providerPayload:
                  providerPayload as any,
              }
            : {}),
        },
      });

    return {
      success:
        true,

      idempotent:
        false,

      data:
        updated,
    };
  }
}
