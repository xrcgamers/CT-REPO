// CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1
// CARETAKE_FINANCE_MVP1_COMPLETION_V1_1_TYPES_FIX
// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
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
  ContractStatus,
  ContractOvertimeChargeStatus,
  ContractSessionPayoutStatus,
  LedgerDirection,
  NotificationType,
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
  InitiateContractOvertimePaymentDto,
} from './dto/initiate-contract-overtime-payment.dto';
import {
  FlutterwaveClient,
} from './flutterwave.client';

import {
  ContractOvertimeSettlementService,
} from '../contract-overtime-settlement.service';

import {
  ContractBillingSettlementService,
} from '../contract-billing-settlement.service';
import {
  FlutterwaveQueueService,
} from './flutterwave-queue.service';
import {
  FlutterwaveWebhookPayload,
} from './flutterwave.types';

import {
  NotificationService,
} from '../../communications/notification.service';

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

    private readonly notifications:
      NotificationService,

    private readonly overtimeSettlement:
      ContractOvertimeSettlementService,

    private readonly contractBillingSettlement:
      ContractBillingSettlementService,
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

    /*
     * CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1
     *
     * Reuse an in-flight checkout before looking for new DUE rows.
     * Those obligations are already PAYMENT_PENDING and therefore
     * intentionally disappear from the normal payable query.
     */
    const existingTransaction =
      await this.prisma
        .paymentTransaction
        .findFirst({
          where: {
            caretakerId:
              caretaker.id,

            provider:
              TransactionProvider.FLUTTERWAVE,

            status: {
              in: [
                TransactionStatus.CREATED,
                TransactionStatus.PENDING,
                TransactionStatus.PENDING_VERIFICATION,
              ],
            },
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
            createdAt:
              'desc',
          },
        });

    if (
      existingTransaction
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        pendingVerification:
          existingTransaction.status ===
          TransactionStatus.PENDING_VERIFICATION,

        message:
          existingTransaction.status ===
          TransactionStatus.PENDING_VERIFICATION
            ? 'Your CareTake fee payment is being verified.'
            : existingTransaction.checkoutUrl
              ? 'Existing CareTake fee checkout returned.'
              : 'Your CareTake fee payment is already being prepared.',

        data:
          existingTransaction,
      };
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

  /*
   * CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
   *
   * Full contract funding is authoritative from the immutable
   * PricingSnapshot. A whole-contract payment intentionally has
   * neither a billing-period target nor an overtime target.
   */
  async initiateContractUpfrontPayment(
    userId: string,
    role: Role,
    contractId: string,
    paymentEmail?: string,
  ) {
    if (
      role !==
      Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only clients can fund contracts.',
      );
    }

    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id:
            contractId,

          clientId:
            userId,
        },

        include: {
          pricingSnapshot:
            true,

          client: {
            select: {
              email: true,
              phone: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found.',
      );
    }

    if (
      contract.status !==
      ContractStatus.PENDING_CLIENT_PAYMENT
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_NOT_AWAITING_PAYMENT',

        message:
          'This contract is not waiting for upfront payment.',
      });
    }

    if (
      !contract.pricingSnapshot
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_SNAPSHOT_MISSING',

        message:
          'The agreed contract price is unavailable.',
      });
    }

    const successful =
      await this.prisma.contractClientPayment.findFirst({
        where: {
          contractId:
            contract.id,

          contractBillingPeriodId:
            null,

          overtimeChargeId:
            null,

          status:
            TransactionStatus.SUCCESSFUL,
        },

        orderBy: {
          completedAt:
            'desc',
        },
      });

    if (successful) {
      return {
        success:
          true,

        idempotent:
          true,

        message:
          'This contract is already funded.',

        data:
          successful,
      };
    }

    const existing =
      await this.prisma.contractClientPayment.findFirst({
        where: {
          contractId:
            contract.id,

          contractBillingPeriodId:
            null,

          overtimeChargeId:
            null,

          status: {
            in: [
              TransactionStatus.CREATED,
              TransactionStatus.PENDING,
              TransactionStatus.PENDING_VERIFICATION,
            ],
          },
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    if (
      existing?.checkoutUrl &&
      existing.status ===
        TransactionStatus.PENDING
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        message:
          'Existing contract checkout returned.',

        data:
          existing,
      };
    }

    const email =
      paymentEmail?.trim() ||
      contract.client.email?.trim();

    if (!email) {
      throw new BadRequestException({
        code:
          'PAYMENT_EMAIL_REQUIRED',

        message:
          'Enter an email address for the contract payment receipt.',
      });
    }

    const amount =
      Number(
        contract.pricingSnapshot.finalAmount,
      );

    if (
      !Number.isInteger(
        amount,
      ) ||
      amount <=
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_AMOUNT_INVALID',

        message:
          'The agreed contract amount is invalid.',
      });
    }

    const currency =
      contract.pricingSnapshot.currency;

    const publicCode =
      `CP-${randomBytes(
        4,
      )
        .toString(
          'hex',
        )
        .toUpperCase()}`;

    const providerReference =
      `CTK-CUF-${publicCode}-${Date.now()}`;

    const payment =
      await this.prisma.contractClientPayment.create({
        data: {
          publicCode,

          contractId:
            contract.id,

          contractBillingPeriodId:
            null,

          overtimeChargeId:
            null,

          clientId:
            userId,

          currency,

          amount,

          provider:
            TransactionProvider.FLUTTERWAVE,

          providerReference,

          status:
            TransactionStatus.CREATED,
        },
      });

    try {
      const hosted =
        await this.client.createHostedPayment({
          txRef:
            providerReference,

          amount,

          currency,

          customer: {
            email,

            name:
              `${contract.client.firstName} ${contract.client.lastName}`.trim(),

            phoneNumber:
              contract.client.phone ??
              undefined,
          },

          transactionPublicCode:
            publicCode,

          paymentPurpose:
            'CONTRACT_UPFRONT',

          title:
            'CareTake Contract Payment',

          description:
            `Full payment for contract ${contract.publicCode}`,
        });

      const updated =
        await this.prisma.contractClientPayment.update({
          where: {
            id:
              payment.id,
          },

          data: {
            status:
              TransactionStatus.PENDING,

            checkoutUrl:
              hosted.checkoutUrl,

            providerPayload:
              hosted.providerPayload as any,
          },
        });

      return {
        success:
          true,

        message:
          'CareTake contract checkout created.',

        data:
          updated,
      };
    } catch (
      error
    ) {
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
        },
      });

      throw error;
    }
  }

  async initiateContractBillingPeriodPayment(
    userId: string,
    role: Role,
    contractId: string,
    periodId: string,
    paymentEmail?: string,
  ) {
    if (
      role !==
      Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only clients can pay contract billing periods',
      );
    }

    const client =
      await this.prisma.user.findUnique({
        where: {
          id:
            userId,
        },

        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
        },
      });

    if (!client) {
      throw new NotFoundException(
        'Client account not found',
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

              pricingSnapshot: {
                select: {
                  currency: true,
                },
              },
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
      period.status ===
      'OPEN'
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_BILL_NOT_READY',

        message:
          'This weekly contract bill is not ready for payment yet.',
      });
    }

    const outstandingAmount =
      Math.max(
        0,
        period.amountDue -
          period.amountConfirmedReceived,
      );

    if (
      outstandingAmount <=
      0
    ) {
      throw new BadRequestException(
        'This contract billing period is already fully paid',
      );
    }

    const email =
      paymentEmail?.trim() ||
      client.email?.trim();

    if (!email) {
      throw new BadRequestException({
        code:
          'PAYMENT_EMAIL_REQUIRED',

        message:
          'Enter an email address for the payment receipt.',
      });
    }

    if (!client.phone) {
      throw new BadRequestException({
        code:
          'PAYMENT_PHONE_REQUIRED',

        message:
          'Add and verify your phone number before paying CareTake.',
      });
    }

    const existing =
      await this.prisma.contractClientPayment.findFirst({
        where: {
          contractBillingPeriodId:
            period.id,

          clientId:
            userId,

          status: {
            in: [
              TransactionStatus.CREATED,
              TransactionStatus.PENDING,
              TransactionStatus.PENDING_VERIFICATION,
            ],
          },
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    if (
      existing?.checkoutUrl &&
      existing.status ===
        TransactionStatus.PENDING
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        message:
          'Existing contract payment checkout returned',

        data:
          existing,
      };
    }

    const publicCode =
      `CP-${randomBytes(
        4,
      )
        .toString(
          'hex',
        )
        .toUpperCase()}`;

    const providerReference =
      `CTK-CBP-${publicCode}-${Date.now()}`;

    const currency =
      period.contract
        .pricingSnapshot
        ?.currency ??
      'UGX';

    const payment =
      await this.prisma.contractClientPayment.create({
        data: {
          publicCode,

          contractId:
            period.contract.id,

          contractBillingPeriodId:
            period.id,

          clientId:
            userId,

          currency,

          amount:
            outstandingAmount,

          provider:
            TransactionProvider.FLUTTERWAVE,

          providerReference,

          status:
            TransactionStatus.CREATED,
        },
      });

    try {
      const hosted =
        await this.client.createHostedPayment({
          txRef:
            providerReference,

          amount:
            outstandingAmount,

          currency,

          customer: {
            email,

            name:
              `${client.firstName} ${client.lastName}`.trim(),

            phoneNumber:
              client.phone ??
              undefined,
          },

          transactionPublicCode:
            publicCode,

          paymentPurpose:
            'CONTRACT_BILLING_PERIOD',

          title:
            'CareTake Contract Payment',

          description:
            `Contract ${period.contract.publicCode} weekly payment`,
        });

      const updated =
        await this.prisma.contractClientPayment.update({
          where: {
            id:
              payment.id,
          },

          data: {
            status:
              TransactionStatus.PENDING,

            checkoutUrl:
              hosted.checkoutUrl,

            providerPayload:
              hosted.providerPayload as any,
          },
        });

      return {
        success:
          true,

        message:
          'Flutterwave contract payment checkout created',

        data:
          updated,
      };
    } catch (
      error
    ) {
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
        },
      });

      throw error;
    }
  }

  async initiateContractOvertimePayment(
    userId: string,
    role: Role,
    overtimeChargeId: string,
    dto: InitiateContractOvertimePaymentDto,
  ) {
    if (
      role !==
      Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only clients can pay contract overtime charges',
      );
    }

    const client =
      await this.prisma.user.findUnique({
        where: {
          id:
            userId,
        },

        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
        },
      });

    if (!client) {
      throw new NotFoundException(
        'Client account not found',
      );
    }

    const charge =
      await this.prisma.contractOvertimeCharge.findUnique({
        where: {
          id:
            overtimeChargeId,
        },

        include: {
          contract: {
            select: {
              id: true,
              publicCode: true,
              clientId: true,
            },
          },

          contractSession: {
            select: {
              id: true,
            },
          },
        },
      });

    if (!charge) {
      throw new NotFoundException(
        'Contract overtime charge not found',
      );
    }

    if (
      charge.contract.clientId !==
      userId
    ) {
      throw new ForbiddenException(
        'You cannot pay this contract overtime charge',
      );
    }

    if (
      charge.status ===
      ContractOvertimeChargeStatus.PAID
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OVERTIME_ALREADY_PAID',

        message:
          'This overtime charge has already been paid.',
      });
    }

    const outstandingAmount =
      Math.max(
        0,
        charge.amountDue -
        charge.amountPaid,
      );

    if (
      outstandingAmount <=
      0
    ) {
      throw new BadRequestException(
        'This overtime charge has no outstanding balance',
      );
    }

    const paymentEmail =
      dto.paymentEmail?.trim() ||
      client.email?.trim();

    if (!paymentEmail) {
      throw new BadRequestException({
        code:
          'PAYMENT_EMAIL_REQUIRED',

        message:
          'Enter an email address for the Mobile Money payment receipt.',
      });
    }

    if (!client.phone) {
      throw new BadRequestException({
        code:
          'PAYMENT_PHONE_REQUIRED',

        message:
          'Add and verify your phone number before paying CareTake.',
      });
    }

    /*
     * If a usable checkout already exists for this charge,
     * reuse it instead of producing multiple simultaneous
     * provider transactions.
     */
    const existing =
      await this.prisma.contractClientPayment.findFirst({
        where: {
          overtimeChargeId:
            charge.id,

          clientId:
            userId,

          status: {
            in: [
              TransactionStatus.CREATED,
              TransactionStatus.PENDING,
              TransactionStatus.PENDING_VERIFICATION,
            ],
          },
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    if (
      existing?.checkoutUrl &&
      existing.status ===
        TransactionStatus.PENDING
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        message:
          'Existing Flutterwave checkout returned',

        data:
          existing,
      };
    }

    const publicCode =
      `CP-${randomBytes(
        4,
      )
        .toString(
          'hex',
        )
        .toUpperCase()}`;

    const providerReference =
      `CTK-COT-${publicCode}-${Date.now()}`;

    const payment =
      await this.prisma.contractClientPayment.create({
        data: {
          publicCode,

          contractId:
            charge.contractId,

          overtimeChargeId:
            charge.id,

          clientId:
            userId,

          currency:
            charge.currency,

          amount:
            outstandingAmount,

          provider:
            TransactionProvider.FLUTTERWAVE,

          providerReference,

          status:
            TransactionStatus.CREATED,
        },
      });

    try {
      const hosted =
        await this.client.createHostedPayment({
          txRef:
            providerReference,

          amount:
            outstandingAmount,

          currency:
            charge.currency,

          customer: {
            email:
              paymentEmail,

            name:
              `${client.firstName} ${client.lastName}`.trim(),

            phoneNumber:
              client.phone ??
              undefined,
          },

          transactionPublicCode:
            publicCode,

          paymentPurpose:
            'CONTRACT_OVERTIME',

          title:
            'CareTake Contract Overtime',

          description:
            `Overtime payment for contract ${charge.contract.publicCode}`,
        });

      const updated =
        await this.prisma.contractClientPayment.update({
          where: {
            id:
              payment.id,
          },

          data: {
            status:
              TransactionStatus.PENDING,

            checkoutUrl:
              hosted.checkoutUrl,

            providerPayload:
              hosted.providerPayload as any,
          },
        });

      await this.prisma.contractOvertimeCharge.update({
        where: {
          id:
            charge.id,
        },

        data: {
          status:
            ContractOvertimeChargeStatus.PENDING_PAYMENT,
        },
      });

      return {
        success:
          true,

        message:
          'Flutterwave overtime checkout created',

        data:
          updated,
      };
    } catch (
      error
    ) {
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
        },
      });

      await this.prisma.contractOvertimeCharge.update({
        where: {
          id:
            charge.id,
        },

        data: {
          status:
            ContractOvertimeChargeStatus.PAYMENT_REQUIRED,
        },
      });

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
    rawBody:
      Buffer | undefined,

    signature:
      string | string[] | undefined,

    legacyHash?:
      string | string[],
  ) {
    const secret =
      this.config.get<string>(
        'FLUTTERWAVE_SECRET_HASH',
      );

    if (!secret) {
      throw new UnauthorizedException(
        'Flutterwave webhook secret is not configured',
      );
    }

    if (
      signature &&
      !Array.isArray(
        signature,
      )
    ) {
      if (!rawBody) {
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
        a.length ===
          b.length &&
        timingSafeEqual(
          a,
          b,
        )
      ) {
        return;
      }

      throw new UnauthorizedException(
        'Invalid Flutterwave webhook signature',
      );
    }

    if (
      legacyHash &&
      !Array.isArray(
        legacyHash,
      )
    ) {
      const a =
        Buffer.from(
          secret,
        );

      const b =
        Buffer.from(
          legacyHash,
        );

      if (
        a.length ===
          b.length &&
        timingSafeEqual(
          a,
          b,
        )
      ) {
        return;
      }
    }

    throw new UnauthorizedException(
      'Invalid Flutterwave webhook signature',
    );
  }

  async acceptWebhook(
    payload:
      FlutterwaveWebhookPayload,
  ) {

    /*
     * Flutterwave transfer payouts do not use tx_ref.
     *
     * v3 transfer callbacks/webhooks use:
     *   event = transfer.completed
     *   event.type = Transfer
     *
     * Newer transfer webhook payloads can use:
     *   type = transfer.disburse
     *
     * Route those events before the existing client-payment
     * tx_ref handling.
     */
    const webhook =
      payload as any;

    const event =
      String(
        webhook?.event ??
        '',
      )
        .trim()
        .toLowerCase();

    const eventType =
      String(
        webhook?.['event.type'] ??
        '',
      )
        .trim()
        .toLowerCase();

    const type =
      String(
        webhook?.type ??
        '',
      )
        .trim()
        .toLowerCase();

    if (
      event ===
        'transfer.completed' ||
      eventType ===
        'transfer' ||
      type ===
        'transfer.disburse'
    ) {
      return this
        .acceptContractTransferWebhook(
          payload,
        );
    }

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
      const contractPayment =
        await this.prisma.contractClientPayment.findFirst({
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

      if (!contractPayment) {
        return {
          accepted:
            true,

          queued:
            false,
        };
      }

      if (
        contractPayment.status ===
        TransactionStatus.SUCCESSFUL
      ) {
        return {
          accepted:
            true,

          queued:
            false,

          duplicate:
            true,
        };
      }

      await this.prisma.contractClientPayment.update({
        where: {
          id:
            contractPayment.id,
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
        accepted:
          true,

        queued:
          true,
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

  private async acceptContractTransferWebhook(
    payload:
      FlutterwaveWebhookPayload,
  ) {
    const webhook =
      payload as any;

    const data =
      webhook?.data ??
      {};

    const reference =
      String(
        data.reference ??
        '',
      ).trim();

    const transferId =
      data.id;

    if (
      !reference ||
      transferId ===
        undefined ||
      transferId ===
        null
    ) {
      return {
        accepted:
          true,

        transfer:
          true,

        matched:
          false,

        queued:
          false,
      };
    }

    const [
      base,
      supplement,
    ] =
      await Promise.all([
        this.prisma
          .contractSessionPayout
          .findFirst({
            where: {
              providerReference:
                reference,
            },

            select: {
              id:
                true,
            },
          }),

        this.prisma
          .contractPayoutSupplement
          .findFirst({
            where: {
              providerReference:
                reference,
            },

            select: {
              id:
                true,
            },
          }),
      ]);

    if (
      !base &&
      !supplement
    ) {
      return {
        accepted:
          true,

        transfer:
          true,

        matched:
          false,

        queued:
          false,
      };
    }

    await this.queue
      .enqueueTransferVerification({
        reference,

        providerTransferId:
          String(
            transferId,
          ),
      });

    return {
      accepted:
        true,

      transfer:
        true,

      matched:
        true,

      queued:
        true,
    };
  }

  async verifyAndSettleTransfer(
    reference:
      string,

    providerTransferId?:
      string,
  ) {
    const base =
      await this.prisma
        .contractSessionPayout
        .findFirst({
          where: {
            providerReference:
              reference,
          },

          select: {
            id:
              true,

            caretakerId:
              true,

            currency:
              true,

            netPayoutAmount:
              true,

            status:
              true,

            providerReference:
              true,
          },
        });

    const supplement =
      base
        ? null
        : await this.prisma
            .contractPayoutSupplement
            .findFirst({
              where: {
                providerReference:
                  reference,
              },

              select: {
                id:
                  true,

                caretakerId:
                  true,

                currency:
                  true,

                netPayoutAmount:
                  true,

                status:
                  true,

                providerReference:
                  true,
              },
            });

    const movement =
      base ??
      supplement;

    if (!movement) {
      return {
        success:
          true,

        ignored:
          true,

        reason:
          'PAYOUT_MOVEMENT_NOT_FOUND',
      };
    }

    const kind =
      base
        ? 'BASE'
        : 'SUPPLEMENT';

    const delegate:
      any =
        base
          ? this.prisma
              .contractSessionPayout
          : this.prisma
              .contractPayoutSupplement;

    if (
      movement.status ===
      ContractSessionPayoutStatus.PAID
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          movement,
      };
    }

    let transfer:
      any =
        null;

    if (
      providerTransferId
    ) {
      const response =
        await this.client
          .getTransfer(
            providerTransferId,
          );

      transfer =
        response.data;
    } else {
      transfer =
        await this.client
          .findTransferByReference(
            reference,
          );
    }

    if (!transfer) {
      return {
        success:
          true,

        pending:
          true,

        message:
          'Flutterwave has not returned this transfer yet.',
      };
    }

    const providerReference =
      String(
        transfer.reference ??
        '',
      );

    const providerCurrency =
      String(
        transfer.currency ??
        '',
      )
        .trim()
        .toUpperCase();

    const providerAmount =
      Number(
        transfer.amount ??
        0,
      );

    if (
      providerReference !==
        reference ||
      providerCurrency !==
        movement.currency
          .toUpperCase() ||
      !Number.isFinite(
        providerAmount,
      ) ||
      providerAmount !==
        movement.netPayoutAmount
    ) {
      throw new BadRequestException({
        code:
          'FLUTTERWAVE_TRANSFER_VERIFICATION_MISMATCH',

        message:
          'Flutterwave transfer verification did not match the expected reference, currency and amount.',
      });
    }

    const providerStatus =
      String(
        transfer.status ??
        '',
      )
        .trim()
        .toUpperCase();

    const now =
      new Date();

    let targetStatus:
      ContractSessionPayoutStatus =
        ContractSessionPayoutStatus.PROCESSING;

    let failureReason:
      string | null =
        null;

    if (
      providerStatus ===
      'SUCCESSFUL'
    ) {
      targetStatus =
        ContractSessionPayoutStatus.PAID;
    } else if (
      providerStatus ===
      'FAILED'
    ) {
      targetStatus =
        ContractSessionPayoutStatus.FAILED;

      failureReason =
        transfer.complete_message ??
        'Flutterwave reported the payout transfer as failed.';
    }

    const changed =
      await delegate
        .updateMany({
          where: {
            id:
              movement.id,

            status: {
              not:
                ContractSessionPayoutStatus.PAID,
            },
          },

          data: {
            provider:
              TransactionProvider.FLUTTERWAVE,

            providerReference:
              reference,

            providerTransferId:
              String(
                transfer.id,
              ),

            lastReconciledAt:
              now,

            status:
              targetStatus,

            processingAt:
              targetStatus ===
              ContractSessionPayoutStatus.PROCESSING
                ? now
                : undefined,

            paidAt:
              targetStatus ===
              ContractSessionPayoutStatus.PAID
                ? now
                : undefined,

            failedAt:
              targetStatus ===
              ContractSessionPayoutStatus.FAILED
                ? now
                : null,

            failureReason,

            ...(targetStatus ===
            ContractSessionPayoutStatus.PAID
              ? {
                  heldAt:
                    null,

                  holdReason:
                    null,
                }
              : {}),
          },
        });

    if (
      changed.count ===
      1 &&
      (
        targetStatus ===
          ContractSessionPayoutStatus.PAID ||
        targetStatus ===
          ContractSessionPayoutStatus.FAILED
      )
    ) {
      await this
        .notifyPayoutStatusOnce({
          caretakerId:
            movement.caretakerId,

          movementId:
            movement.id,

          reference,

          kind,

          status:
            targetStatus,

          failureReason,
        });
    }

    return {
      success:
        true,

      providerStatus,

      data:
        await delegate
          .findUnique({
            where: {
              id:
                movement.id,
            },
          }),
    };
  }

  private async notifyPayoutStatusOnce(input: {
    caretakerId:
      string;

    movementId:
      string;

    reference:
      string;

    kind:
      'BASE' | 'SUPPLEMENT';

    status:
      ContractSessionPayoutStatus;

    failureReason:
      string | null;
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

      const referenceType =
        input.status ===
        ContractSessionPayoutStatus.PAID
          ? 'CONTRACT_PAYOUT_PAID'
          : `CONTRACT_PAYOUT_FAILED:${input.reference}`;

      const existing =
        await this.prisma
          .notification
          .findFirst({
            where: {
              userId:
                caretaker.userId,

              type:
                NotificationType.SYSTEM,

              referenceType,

              referenceId:
                input.movementId,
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
            input.status ===
            ContractSessionPayoutStatus.PAID
              ? 'Contract payout sent'
              : 'Contract payout needs attention',

          body:
            input.status ===
            ContractSessionPayoutStatus.PAID
              ? (
                  input.kind ===
                  'SUPPLEMENT'
                    ? 'Your supplemental contract payout has been confirmed paid.'
                    : 'Your contract payout has been confirmed paid.'
                )
              : (
                  input.failureReason ??
                  'Your contract payout could not be completed. CareTake will review it.'
                ),

          data: {
            event:
              input.status ===
              ContractSessionPayoutStatus.PAID
                ? 'CONTRACT_PAYOUT_PAID'
                : 'CONTRACT_PAYOUT_FAILED',

            movementKind:
              input.kind,

            providerReference:
              input.reference,
          },

          referenceType,

          referenceId:
            input.movementId,

          actionRequired:
            input.status ===
            ContractSessionPayoutStatus.FAILED,
        });
    } catch {
      /*
       * Provider settlement is authoritative. Notification delivery
       * must never roll back a money-state transition.
       */
    }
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
      return this.verifyAndSettleContractClientPayment(
        txRef,
        providerTransactionId,
      );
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

    const terminalFailure =
      verifiedStatus ===
        'failed' ||
      verifiedStatus ===
        'cancelled';

    if (
      referenceMatches &&
      currencyMatches &&
      amountMatches &&
      terminalFailure
    ) {
      await this
        .releaseFailedInitiation(
          transaction.id,
        );

      const failed =
        await this.prisma
          .paymentTransaction
          .update({
            where: {
              id:
                transaction.id,
            },

            data: {
              providerTransactionId,

              status:
                TransactionStatus.FAILED,

              verifiedAt:
                new Date(),

              failedAt:
                new Date(),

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

      const failedCaretaker =
        await this.prisma
          .caretakerProfile
          .findUnique({
            where: {
              id:
                transaction.caretakerId,
            },

            select: {
              userId:
                true,
            },
          });

      if (
        failedCaretaker?.userId
      ) {
        await this
          .notifyCommissionPaymentOnce({
            caretakerUserId:
              failedCaretaker.userId,

            transactionId:
              transaction.id,

            status:
              'FAILED',

            title:
              'CareTake fee payment not completed',

            body:
              'Your CareTake fee payment was not completed. The fee is available to pay again.',
          });
      }

      return {
        success:
          true,

        failed:
          true,

        data:
          failed,
      };
    }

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

    await this
      .notifyCommissionPaymentOnce({
        caretakerUserId:
          caretaker.userId,

        transactionId:
          transaction.id,

        status:
          'SUCCESSFUL',

        title:
          'CareTake fees paid',

        body:
          `Your CareTake fee payment of ${transaction.currency} ${transaction.amount.toLocaleString()} has been verified.`,
      });

    return {
      success: true,
      data:
        settled,
    };
  }

  private async notifyCommissionPaymentOnce(input: {
    caretakerUserId:
      string;

    transactionId:
      string;

    status:
      'SUCCESSFUL' |
      'FAILED';

    title:
      string;

    body:
      string;
  }) {
    try {
      const referenceType =
        input.status ===
        'SUCCESSFUL'
          ? 'COMMISSION_PAYMENT_SUCCESSFUL'
          : 'COMMISSION_PAYMENT_FAILED';

      const existing =
        await this.prisma
          .notification
          .findFirst({
            where: {
              userId:
                input.caretakerUserId,

              type:
                NotificationType.SYSTEM,

              referenceType,

              referenceId:
                input.transactionId,
            },

            select: {
              id:
                true,
            },
          });

      if (
        existing
      ) {
        return;
      }

      await this.notifications
        .create({
          userId:
            input.caretakerUserId,

          type:
            NotificationType.SYSTEM,

          title:
            input.title,

          body:
            input.body,

          data: {
            event:
              input.status ===
              'SUCCESSFUL'
                ? 'COMMISSION_PAYMENT_SUCCESSFUL'
                : 'COMMISSION_PAYMENT_FAILED',
          },

          referenceType,

          referenceId:
            input.transactionId,

          actionRequired:
            input.status ===
            'FAILED',
        });
    } catch {
      /*
       * Commission settlement is authoritative. Notification delivery
       * must never roll back a successful financial transition.
       */
    }
  }


  private async verifyAndSettleContractClientPayment(
    txRef: string,
    providerTransactionId: string,
  ) {
    const payment =
      await this.prisma.contractClientPayment.findFirst({
        where: {
          providerReference:
            txRef,

          provider:
            TransactionProvider.FLUTTERWAVE,
        },


      });

    if (!payment) {
      return {
        success:
          true,

        ignored:
          true,

        reason:
          'TRANSACTION_NOT_FOUND',
      };
    }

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

    const isUpfrontContractPayment =
      !payment.overtimeChargeId &&
      !payment.contractBillingPeriodId;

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

    const valid =
      verifiedTxRef ===
        payment.providerReference &&
      verifiedStatus ===
        'successful' &&
      verifiedCurrency ===
        payment.currency.toUpperCase() &&
      Number.isFinite(
        verifiedAmount,
      ) &&
      verifiedAmount >=
        payment.amount;

    if (!valid) {
      await this.prisma.contractClientPayment.update({
        where: {
          id:
            payment.id,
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
        'Flutterwave verification did not match the expected contract payment reference, status, currency, and amount',
      );
    }

    if (
      isUpfrontContractPayment
    ) {
      const now =
        new Date();

      const settled =
        await this.prisma.$transaction(
          async tx => {
            const current =
              await tx.contractClientPayment.findUnique({
                where: {
                  id:
                    payment.id,
                },
              });

            if (!current) {
              throw new NotFoundException(
                'Contract payment disappeared during settlement.',
              );
            }

            if (
              current.status ===
              TransactionStatus.SUCCESSFUL
            ) {
              return current;
            }

            const updatedPayment =
              await tx.contractClientPayment.update({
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

                  failedAt:
                    null,

                  providerPayload:
                    verified as any,
                },
              });

            const contractChanged =
              await tx.contract.updateMany({
                where: {
                  id:
                    current.contractId,

                  clientId:
                    current.clientId,

                  status:
                    ContractStatus.PENDING_CLIENT_PAYMENT,
                },

                data: {
                  status:
                    ContractStatus.PENDING_CT_CONFIRMATION,
                },
              });

            if (
              contractChanged.count !==
              1
            ) {
              throw new ConflictException(
                'The contract changed while payment was being verified.',
              );
            }

            return updatedPayment;
          },
        );

      return {
        success:
          true,

        funded:
          true,

        message:
          'Contract payment verified. CareTake can now match the primary caretaker.',

        data:
          settled,
      };
    }



    if (
      payment.overtimeChargeId
    ) {
      const settled =
        await this.overtimeSettlement
          .confirmSuccessfulPayment(
            payment.id,
            {
              providerTransactionId,

              providerReference:
                payment.providerReference,

              providerPayload:
                verified,
            },
          );

      /*
       * CARETAKE_LATE_OVERTIME_SUPPLEMENT_V1
       *
       * If the base occurrence payout has already been PAID,
       * overtime received later becomes its own money movement.
       */
      await this.ensureLateOvertimeSupplement(
        payment.overtimeChargeId,
      );

      return settled;
    }

    if (
      payment.contractBillingPeriodId
    ) {
      return this.contractBillingSettlement.confirmSuccessfulPayment(
        payment.id,
        {
          providerTransactionId,

          providerReference:
            payment.providerReference,

          providerPayload:
            verified,
        },
      );
    }

    throw new BadRequestException(
      'Contract payment settlement target could not be resolved',
    );
  }

  private async ensureLateOvertimeSupplement(
    overtimeChargeId:
      string,
  ) {
    const charge =
      await this.prisma
        .contractOvertimeCharge
        .findUnique({
          where: {
            id:
              overtimeChargeId,
          },
        });

    if (
      !charge ||
      charge.status !==
        ContractOvertimeChargeStatus.PAID ||
      charge.amountPaid <=
        0
    ) {
      return;
    }

    const payout =
      await this.prisma
        .contractSessionPayout
        .findUnique({
          where: {
            contractSessionId:
              charge.contractSessionId,
          },
        });

    if (
      !payout ||
      payout.status !==
        ContractSessionPayoutStatus.PAID
    ) {
      /*
       * If the base payout has not yet been paid, the normal payout
       * reconciliation path may still include paid overtime directly.
       */
      return;
    }

    const supplementalGross =
      Math.max(
        0,
        charge.amountPaid -
          payout.overtimeGrossAmount,
      );

    if (
      supplementalGross <=
      0
    ) {
      return;
    }

    const existing =
      await this.prisma
        .contractPayoutSupplement
        .findUnique({
          where: {
            contractSessionPayoutId_reason: {
              contractSessionPayoutId:
                payout.id,

              reason:
                'LATE_OVERTIME',
            },
          },
        });

    if (
      existing &&
      existing.status !==
        ContractSessionPayoutStatus.EARNED
    ) {
      return;
    }

    const feePercent =
      Number(
        payout.caretakeFeePercent,
      );

    const feeAmount =
      Math.round(
        supplementalGross *
          (
            feePercent /
            100
          ),
      );

    const netAmount =
      Math.max(
        0,
        supplementalGross -
          feeAmount,
      );

    if (existing) {
      await this.prisma
        .contractPayoutSupplement
        .update({
          where: {
            id:
              existing.id,
          },

          data: {
            grossAmount:
              supplementalGross,

            caretakeFeePercent:
              payout.caretakeFeePercent,

            caretakeFeeAmount:
              feeAmount,

            netPayoutAmount:
              netAmount,

            earnedAt:
              existing.earnedAt ??
              new Date(),
          },
        });

      return;
    }

    await this.prisma
      .contractPayoutSupplement
      .create({
        data: {
          contractSessionPayoutId:
            payout.id,

          contractSessionId:
            payout.contractSessionId,

          caretakerId:
            payout.caretakerId,

          currency:
            payout.currency,

          grossAmount:
            supplementalGross,

          caretakeFeePercent:
            payout.caretakeFeePercent,

          caretakeFeeAmount:
            feeAmount,

          netPayoutAmount:
            netAmount,

          reason:
            'LATE_OVERTIME',

          status:
            ContractSessionPayoutStatus.EARNED,

          earnedAt:
            new Date(),
        },
      });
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
