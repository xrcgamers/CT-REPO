import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CommissionStatus,
  LedgerDirection,
  LedgerEntryType,
  Role,
  TransactionProvider,
  TransactionStatus,
} from '@prisma/client';
import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'crypto';

import {
  PrismaService,
} from '../../../database/prisma.service';
import {
  InitiateCommissionPaymentDto,
} from './dto/initiate-commission-payment.dto';
import {
  FlutterwaveClient,
} from './flutterwave.client';
import {
  FlutterwaveQueueService,
} from './flutterwave-queue.service';
import {
  FlutterwaveWebhookPayload,
} from './flutterwave.types';

@Injectable()
export class FlutterwaveService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly config:
      ConfigService,
    private readonly client:
      FlutterwaveClient,
    private readonly queue:
      FlutterwaveQueueService,
  ) {}

  async initiateCommissionPayment(
    userId: string,
    role: Role,
    dto: InitiateCommissionPaymentDto,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only caretakers can pay commission obligations',
      );
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        include: {
          user: {
            select: {
              email: true,
              phone: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    const paymentEmail =
      dto.paymentEmail?.trim() ||
      caretaker.user.email?.trim();

    if (!paymentEmail) {
      throw new BadRequestException({
        code: 'PAYMENT_EMAIL_REQUIRED',
        message: 'Enter an email address for the Mobile Money payment receipt.',
      });
    }

    if (!caretaker.user.phone) {
      throw new BadRequestException({
        code: 'PAYMENT_PHONE_REQUIRED',
        message: 'Add and verify your phone number before paying Caretake fees.',
      });
    }

    const obligationWhere: any = {
      caretakerId:
        caretaker.id,
      status: {
        in: [
          CommissionStatus.DUE,
          CommissionStatus.OVERDUE,
        ],
      },
    };

    if (
      dto.obligationIds?.length
    ) {
      obligationWhere.id = {
        in:
          dto.obligationIds,
      };
    }

    const obligations =
      await this.prisma.commissionObligation.findMany({
        where:
          obligationWhere,
        orderBy: {
          dueAt: 'asc',
        },
        take: 100,
      });

    if (
      obligations.length ===
      0
    ) {
      throw new BadRequestException(
        'No payable commission obligations were found',
      );
    }

    if (
      dto.obligationIds?.length &&
      obligations.length !==
        dto.obligationIds.length
    ) {
      throw new BadRequestException(
        'One or more selected obligations are unavailable, already pending, paid, or do not belong to this caretaker',
      );
    }

    const currencies =
      new Set(
        obligations.map(
          (row) =>
            row.currency,
        ),
      );

    if (
      currencies.size !== 1
    ) {
      throw new BadRequestException(
        'Commission obligations with different currencies cannot be paid in one transaction',
      );
    }

    const items =
      obligations.map(
        (obligation) => ({
          obligation,
          amount:
            Math.max(
              0,
              obligation.amountDue -
                obligation.amountPaid,
            ),
        }),
      )
      .filter(
        (item) =>
          item.amount >
          0,
      );

    if (
      items.length ===
      0
    ) {
      throw new BadRequestException(
        'Selected commission obligations have no outstanding balance',
      );
    }

    const amount =
      items.reduce(
        (
          total,
          item,
        ) =>
          total +
          item.amount,
        0,
      );

    const currency =
      items[0]
        .obligation
        .currency;

    const publicCode =
      this.generatePublicCode();

    const providerReference =
      `CTK-COM-${publicCode}-${Date.now()}`;

    const transaction =
      await this.prisma.$transaction(
        async (tx) => {
          const created =
            await tx.paymentTransaction.create({
              data: {
                publicCode,
                caretakerId:
                  caretaker.id,
                provider:
                  TransactionProvider.FLUTTERWAVE,
                providerReference,
                currency,
                amount,
                status:
                  TransactionStatus.CREATED,
                items: {
                  create:
                    items.map(
                      (item) => ({
                        commissionObligationId:
                          item.obligation.id,
                        amount:
                          item.amount,
                      }),
                    ),
                },
              },
              include: {
                items: true,
              },
            });

          const claimed =
            await tx.commissionObligation.updateMany({
              where: {
                id: {
                  in:
                    items.map(
                      (item) =>
                        item.obligation.id,
                    ),
                },
                caretakerId:
                  caretaker.id,
                status: {
                  in: [
                    CommissionStatus.DUE,
                    CommissionStatus.OVERDUE,
                  ],
                },
              },
              data: {
                status:
                  CommissionStatus.PAYMENT_PENDING,
              },
            });

          if (
            claimed.count !==
            items.length
          ) {
            throw new ConflictException(
              'A commission obligation changed while payment was being created. Please try again.',
            );
          }

          return created;
        },
      );

    try {
      const hosted =
        await this.client.createHostedPayment({
          txRef:
            providerReference,
          amount,
          currency,
          customer: {
            email:
              paymentEmail,
            name:
              `${caretaker.user.firstName} ${caretaker.user.lastName}`.trim(),
            phoneNumber:
              caretaker.user.phone ??
              undefined,
          },
          transactionPublicCode:
            publicCode,
        });

      const updated =
        await this.prisma.paymentTransaction.update({
          where: {
            id:
              transaction.id,
          },
          data: {
            status:
              TransactionStatus.PENDING,
            checkoutUrl:
              hosted.checkoutUrl,
            providerPayload:
              hosted.providerPayload as any,
          },
          include: {
            items: {
              include: {
                commissionObligation:
                  true,
              },
            },
          },
        });

      return {
        success: true,
        message:
          'Flutterwave checkout created',
        data: updated,
      };
    } catch (error) {
      await this.releaseFailedInitiation(
        transaction.id,
      );

      throw error;
    }
  }

  async listMyTransactions(
    userId: string,
    role: Role,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only caretakers can view commission payment transactions',
      );
    }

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

    const transactions =
      await this.prisma.paymentTransaction.findMany({
        where: {
          caretakerId:
            caretaker.id,
          provider:
            TransactionProvider.FLUTTERWAVE,
        },
        include: {
          items: {
            include: {
              commissionObligation:
                true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    return {
      success: true,
      data:
        transactions,
    };
  }

  verifyWebhookSignature(
    rawBody: Buffer | undefined,
    signature:
      string | string[] | undefined,
  ) {
    const secret =
      this.config.get<string>(
        'FLUTTERWAVE_SECRET_HASH',
      );

    if (
      !secret
    ) {
      throw new UnauthorizedException(
        'Flutterwave webhook secret is not configured',
      );
    }

    if (
      !rawBody ||
      !signature ||
      Array.isArray(
        signature,
      )
    ) {
      throw new UnauthorizedException(
        'Invalid Flutterwave webhook signature',
      );
    }

    const expected =
      createHmac(
        'sha256',
        secret,
      )
        .update(
          rawBody,
        )
        .digest(
          'base64',
        );

    const a =
      Buffer.from(
        expected,
      );

    const b =
      Buffer.from(
        signature,
      );

    if (
      a.length !==
        b.length ||
      !timingSafeEqual(
        a,
        b,
      )
    ) {
      throw new UnauthorizedException(
        'Invalid Flutterwave webhook signature',
      );
    }
  }

  async acceptWebhook(
    payload:
      FlutterwaveWebhookPayload,
  ) {
    const txRef =
      payload.data?.tx_ref;

    const providerTransactionId =
      payload.data?.id;

    if (
      !txRef ||
      providerTransactionId ===
        undefined ||
      providerTransactionId ===
        null
    ) {
      /*
       * Acknowledge unrelated webhook payloads.
       * They are not actionable for commission settlement.
       */
      return {
        accepted: true,
        queued: false,
      };
    }

    const transaction =
      await this.prisma.paymentTransaction.findFirst({
        where: {
          providerReference:
            String(
              txRef,
            ),
          provider:
            TransactionProvider.FLUTTERWAVE,
        },
        select: {
          id: true,
          status: true,
        },
      });

    if (!transaction) {
      return {
        accepted: true,
        queued: false,
      };
    }

    if (
      transaction.status ===
      TransactionStatus.SUCCESSFUL
    ) {
      return {
        accepted: true,
        queued: false,
        duplicate: true,
      };
    }

    await this.prisma.paymentTransaction.update({
      where: {
        id:
          transaction.id,
      },
      data: {
        providerTransactionId:
          String(
            providerTransactionId,
          ),
        status:
          TransactionStatus.PENDING_VERIFICATION,
        providerPayload:
          payload as any,
      },
    });

    await this.queue.enqueueVerification({
      txRef:
        String(
          txRef,
        ),
      providerTransactionId:
        String(
          providerTransactionId,
        ),
    });

    return {
      accepted: true,
      queued: true,
    };
  }

  async verifyAndSettle(
    txRef: string,
    providerTransactionId:
      string,
  ) {
    const transaction =
      await this.prisma.paymentTransaction.findFirst({
        where: {
          providerReference:
            txRef,
          provider:
            TransactionProvider.FLUTTERWAVE,
        },
        include: {
          items: true,
        },
      });

    if (!transaction) {
      return {
        success: true,
        ignored: true,
        reason:
          'TRANSACTION_NOT_FOUND',
      };
    }

    if (
      transaction.status ===
      TransactionStatus.SUCCESSFUL
    ) {
      return {
        success: true,
        idempotent: true,
        data:
          transaction,
      };
    }

    const verified =
      await this.client.verifyTransaction(
        providerTransactionId,
      );

    const data =
      verified.data;

    if (!data) {
      throw new BadRequestException(
        'Flutterwave verification did not return transaction data',
      );
    }

    const verifiedTxRef =
      String(
        data.tx_ref ??
          '',
      );

    const verifiedStatus =
      String(
        data.status ??
          '',
      ).toLowerCase();

    const verifiedCurrency =
      String(
        data.currency ??
          '',
      ).toUpperCase();

    const verifiedAmount =
      Number(
        data.amount ??
          0,
      );

    const referenceMatches =
      verifiedTxRef ===
      transaction.providerReference;

    const statusMatches =
      verifiedStatus ===
      'successful';

    const currencyMatches =
      verifiedCurrency ===
      transaction.currency.toUpperCase();

    const amountMatches =
      Number.isFinite(
        verifiedAmount,
      ) &&
      verifiedAmount >=
        transaction.amount;

    if (
      !referenceMatches ||
      !statusMatches ||
      !currencyMatches ||
      !amountMatches
    ) {
      await this.prisma.paymentTransaction.update({
        where: {
          id:
            transaction.id,
        },
        data: {
          providerTransactionId,
          status:
            TransactionStatus.PENDING_VERIFICATION,
          verifiedAt:
            new Date(),
          providerPayload:
            verified as any,
        },
      });

      throw new BadRequestException(
        'Flutterwave verification did not match the expected transaction reference, status, currency, and amount',
      );
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id:
            transaction.caretakerId,
        },
        select: {
          userId: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found during settlement',
      );
    }

    const now =
      new Date();

    const settled =
      await this.prisma.$transaction(
        async (tx) => {
          const current =
            await tx.paymentTransaction.findUnique({
              where: {
                id:
                  transaction.id,
              },
              include: {
                items: true,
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
            return current;
          }

          for (
            const item of
              current.items
          ) {
            const obligation =
              await tx.commissionObligation.findUnique({
                where: {
                  id:
                    item.commissionObligationId,
                },
              });

            if (!obligation) {
              throw new NotFoundException(
                'Commission obligation not found during settlement',
              );
            }

            const newAmountPaid =
              Math.min(
                obligation.amountDue,
                obligation.amountPaid +
                  item.amount,
              );

            await tx.commissionObligation.update({
              where: {
                id:
                  obligation.id,
              },
              data: {
                amountPaid:
                  newAmountPaid,
                status:
                  newAmountPaid >=
                  obligation.amountDue
                    ? CommissionStatus.PAID
                    : CommissionStatus.DUE,
              },
            });

            await tx.ledgerEntry.create({
              data: {
                entryType:
                  LedgerEntryType.COMMISSION_PAYMENT,
                direction:
                  LedgerDirection.CREDIT,
                currency:
                  current.currency,
                amount:
                  item.amount,
                userId:
                  caretaker.userId,
                commissionObligationId:
                  obligation.id,
                paymentTransactionId:
                  current.id,
                description:
                  'Caretake commission payment verified by Flutterwave',
                metadata: {
                  provider:
                    TransactionProvider.FLUTTERWAVE,
                  providerTransactionId,
                  providerReference:
                    current.providerReference,
                },
              },
            });
          }

          return tx.paymentTransaction.update({
            where: {
              id:
                current.id,
            },
            data: {
              providerTransactionId,
              status:
                TransactionStatus.SUCCESSFUL,
              verifiedAt:
                now,
              completedAt:
                now,
              providerPayload:
                verified as any,
            },
            include: {
              items: {
                include: {
                  commissionObligation:
                    true,
                },
              },
            },
          });
        },
      );

    return {
      success: true,
      data:
        settled,
    };
  }

  private async releaseFailedInitiation(
    transactionId:
      string,
  ) {
    const now =
      new Date();

    await this.prisma.$transaction(
      async (tx) => {
        const transaction =
          await tx.paymentTransaction.findUnique({
            where: {
              id:
                transactionId,
            },
            include: {
              items: {
                include: {
                  commissionObligation:
                    true,
                },
              },
            },
          });

        if (!transaction) {
          return;
        }

        await tx.paymentTransaction.update({
          where: {
            id:
              transaction.id,
          },
          data: {
            status:
              TransactionStatus.FAILED,
            failedAt:
              now,
          },
        });

        for (
          const item of
            transaction.items
        ) {
          const obligation =
            item.commissionObligation;

          if (
            obligation.status !==
            CommissionStatus.PAYMENT_PENDING
          ) {
            continue;
          }

          await tx.commissionObligation.update({
            where: {
              id:
                obligation.id,
            },
            data: {
              status:
                obligation.dueAt <
                now
                  ? CommissionStatus.OVERDUE
                  : CommissionStatus.DUE,
            },
          });
        }
      },
    );
  }

  private generatePublicCode() {
    return `PT-${randomBytes(
      4,
    )
      .toString(
        'hex',
      )
      .toUpperCase()}`;
  }
}
