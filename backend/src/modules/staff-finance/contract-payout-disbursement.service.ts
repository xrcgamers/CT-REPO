// CARETAKE_FINANCE_MVP1_COMPLETION_V1_1_TYPES_FIX
// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

import {
  CaretakerPayoutMethodType,
  ContractSessionPayoutStatus,
  MobileMoneyProvider,
  NotificationType,
  Prisma,
  TransactionProvider,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  FlutterwaveClient,
} from '../finance/flutterwave/flutterwave.client';

import {
  NotificationService,
} from '../communications/notification.service';

type MovementKind =
  | 'BASE'
  | 'SUPPLEMENT';

type DestinationSnapshot = {
  id?: string | null;
  type?: string | null;
  currency?: string | null;

  mobileMoneyProvider?: string | null;
  mobileMoneyNumber?: string | null;
  mobileMoneyName?: string | null;

  bankName?: string | null;
  bankCode?: string | null;
  bankBranchCode?: string | null;
  bankAccountNumber?: string | null;
  bankAccountName?: string | null;

  verifiedAt?: string | null;
};

@Injectable()
export class ContractPayoutDisbursementService {
  constructor(
    private readonly prisma:
      PrismaService,

    private readonly flutterwave:
      FlutterwaveClient,

    private readonly config:
      ConfigService,

    private readonly notifications:
      NotificationService,
  ) {}

  submit(
    payoutId:
      string,
  ) {
    return this.submitMovement(
      'BASE',
      payoutId,
    );
  }

  submitSupplement(
    supplementId:
      string,
  ) {
    return this.submitMovement(
      'SUPPLEMENT',
      supplementId,
    );
  }

  reconcile(
    payoutId:
      string,
  ) {
    return this.reconcileMovement(
      'BASE',
      payoutId,
    );
  }

  reconcileSupplement(
    supplementId:
      string,
  ) {
    return this.reconcileMovement(
      'SUPPLEMENT',
      supplementId,
    );
  }

  retry(
    payoutId:
      string,
  ) {
    return this.retryMovement(
      'BASE',
      payoutId,
    );
  }

  retrySupplement(
    supplementId:
      string,
  ) {
    return this.retryMovement(
      'SUPPLEMENT',
      supplementId,
    );
  }

  private delegate(
    kind:
      MovementKind,
  ): any {
    return kind ===
      'BASE'
      ? this.prisma
          .contractSessionPayout
      : this.prisma
          .contractPayoutSupplement;
  }

  private async loadMovement(
    kind:
      MovementKind,

    id:
      string,
  ): Promise<any> {
    const delegate =
      this.delegate(
        kind,
      );

    const row =
      await delegate
        .findUnique({
          where: {
            id,
          },

          ...(
            kind ===
            'SUPPLEMENT'
              ? {
                  include: {
                    payout: {
                      select: {
                        contractId:
                          true,
                      },
                    },
                  },
                }
              : {}
          ),
        });

    if (!row) {
      throw new NotFoundException(
        kind ===
          'BASE'
          ? 'Contract payout not found'
          : 'Contract payout supplement not found',
      );
    }

    return row;
  }

  private prefix(
    kind:
      MovementKind,
  ) {
    return kind ===
      'BASE'
      ? 'CTK-CSP'
      : 'CTK-CPS';
  }

  private snapshot(
    value:
      Prisma.JsonValue |
      null,
  ): DestinationSnapshot {
    if (
      !value ||
      Array.isArray(
        value,
      ) ||
      typeof value !==
        'object'
    ) {
      throw new BadRequestException({
        code:
          'PAYOUT_DESTINATION_SNAPSHOT_MISSING',

        message:
          'This payout does not have an authorized payout destination snapshot. Release it again before submission.',
      });
    }

    return value as
      DestinationSnapshot;
  }

  private assertTransferExecutionEnabled() {
    const enabled =
      String(
        this.config.get(
          'FLUTTERWAVE_API_EXECUTION_ENABLED',
        ) ??
        '',
      )
        .trim()
        .toLowerCase() ===
      'true';

    if (!enabled) {
      throw new BadRequestException({
        code:
          'FLUTTERWAVE_TRANSFER_EXECUTION_DISABLED',

        message:
          'Payout transfer execution is disabled in this environment.',
      });
    }
  }

  private async submitMovement(
    kind:
      MovementKind,

    id:
      string,
  ) {
    let row =
      await this.loadMovement(
        kind,
        id,
      );

    if (
      row.status ===
      ContractSessionPayoutStatus.PAID
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        message:
          'This payout movement is already paid.',

        data:
          row,
      };
    }

    if (
      row.status !==
      ContractSessionPayoutStatus.PROCESSING
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PAYOUT_NOT_PROCESSING',

        message:
          'Only a staff-released payout in PROCESSING status can be submitted.',
      });
    }

    const destination =
      this.snapshot(
        row.payoutDestinationSnapshot,
      );

    let accountBank:
      string;

    let accountNumber:
      string;

    let beneficiaryName:
      string;

    let destinationBranchCode:
      string | undefined;

    if (
      destination.type ===
      CaretakerPayoutMethodType.BANK
    ) {
      if (
        !destination.bankCode ||
        !destination.bankBranchCode ||
        !destination.bankAccountNumber ||
        !destination.bankAccountName
      ) {
        return this.hold(
          kind,
          row.id,
          'The authorized Uganda bank payout destination is incomplete. Bank code, branch code, account number and account name are required.',
        );
      }

      accountBank =
        destination.bankCode;

      accountNumber =
        destination.bankAccountNumber;

      beneficiaryName =
        destination.bankAccountName;

      destinationBranchCode =
        destination.bankBranchCode;
    } else if (
      destination.type ===
      CaretakerPayoutMethodType.MOBILE_MONEY
    ) {
      if (
        !destination.mobileMoneyProvider ||
        !destination.mobileMoneyNumber ||
        !destination.mobileMoneyName
      ) {
        return this.hold(
          kind,
          row.id,
          'The authorized Mobile Money payout destination is incomplete.',
        );
      }

      accountBank =
        this.mobileMoneyCode(
          destination.mobileMoneyProvider as
            MobileMoneyProvider,
        );

      accountNumber =
        this.ugandaMobileNumber(
          destination.mobileMoneyNumber,
        );

      beneficiaryName =
        destination.mobileMoneyName;
    } else {
      return this.hold(
        kind,
        row.id,
        'This payout destination type is not supported yet.',
      );
    }

    /*
     * Do not claim the movement at all while live provider execution
     * is disabled. This keeps local development side-effect free.
     */
    this.assertTransferExecutionEnabled();

    const delegate =
      this.delegate(
        kind,
      );

    const providerReference =
      row.providerReference ??
      `${this.prefix(
        kind,
      )}-${row.id}`;

    if (
      row.providerTransferId
    ) {
      return this.reconcileMovement(
        kind,
        row.id,
      );
    }

    /*
     * A previous request already claimed this movement.
     * Never blindly create another transfer. Recover by deterministic
     * reference instead.
     */
    if (
      row.transferClaimedAt
    ) {
      const recovered =
        await this.flutterwave
          .findTransferByReference(
            providerReference,
          );

      if (
        recovered?.id
      ) {
        await delegate
          .update({
            where: {
              id:
                row.id,
            },

            data: {
              provider:
                TransactionProvider.FLUTTERWAVE,

              providerReference,

              providerTransferId:
                String(
                  recovered.id,
                ),

              lastReconciledAt:
                new Date(),
            },
          });

        return this.applyTransferStatus(
          kind,
          row.id,
          recovered,
        );
      }

      return {
        success:
          true,

        pending:
          true,

        message:
          'This payout was already claimed for provider submission. No second transfer was created; reconcile it again after the provider has had time to register the reference.',

        data:
          row,
      };
    }

    /*
     * Atomic local transfer claim.
     *
     * Two concurrent API calls cannot both acquire this transition.
     */
    const claim =
      await delegate
        .updateMany({
          where: {
            id:
              row.id,

            status:
              ContractSessionPayoutStatus.PROCESSING,

            transferClaimedAt:
              null,
          },

          data: {
            provider:
              TransactionProvider.FLUTTERWAVE,

            providerReference,

            transferClaimedAt:
              new Date(),
          },
        });

    if (
      claim.count !==
      1
    ) {
      row =
        await this.loadMovement(
          kind,
          row.id,
        );

      if (
        row.status ===
        ContractSessionPayoutStatus.PAID
      ) {
        return {
          success:
            true,

          idempotent:
            true,

          data:
            row,
        };
      }

      return {
        success:
          true,

        pending:
          true,

        message:
          'Another request already claimed this payout movement. No duplicate transfer was created.',

        data:
          row,
      };
    }

    /*
     * Remote-success/local-failure recovery check before POST /transfers.
     */
    const recovered =
      await this.flutterwave
        .findTransferByReference(
          providerReference,
        );

    if (
      recovered?.id
    ) {
      await delegate
        .update({
          where: {
            id:
              row.id,
          },

          data: {
            provider:
              TransactionProvider.FLUTTERWAVE,

            providerReference,

            providerTransferId:
              String(
                recovered.id,
              ),

            lastReconciledAt:
              new Date(),
          },
        });

      return this.applyTransferStatus(
        kind,
        row.id,
        recovered,
      );
    }

    const created =
      await this.flutterwave
        .createTransfer({
          accountBank,

          accountNumber,

          amount:
            row.netPayoutAmount,

          currency:
            row.currency,

          beneficiaryName,

          destinationBranchCode,

          reference:
            providerReference,

          narration:
            kind ===
            'BASE'
              ? `CareTake contract session payout ${row.id}`
              : `CareTake contract supplemental payout ${row.id}`,

          meta: {
            purpose:
              kind ===
              'BASE'
                ? 'CONTRACT_SESSION_PAYOUT'
                : 'CONTRACT_PAYOUT_SUPPLEMENT',

            payoutMovementKind:
              kind,

            contractPayoutId:
              kind ===
              'BASE'
                ? row.id
                : row.contractSessionPayoutId,

            supplementId:
              kind ===
              'SUPPLEMENT'
                ? row.id
                : undefined,

            contractId:
              row.contractId ??
              row.payout
                ?.contractId,

            contractSessionId:
              row.contractSessionId,

            caretakerId:
              row.caretakerId,
          },
        });

    await delegate
      .update({
        where: {
          id:
            row.id,
        },

        data: {
          provider:
            TransactionProvider.FLUTTERWAVE,

          providerReference,

          providerTransferId:
            String(
              created.transfer.id,
            ),

          lastReconciledAt:
            new Date(),
        },
      });

    return this.applyTransferStatus(
      kind,
      row.id,
      created.transfer,
    );
  }

  private async reconcileMovement(
    kind:
      MovementKind,

    id:
      string,
  ) {
    const row =
      await this.loadMovement(
        kind,
        id,
      );

    if (
      row.status ===
      ContractSessionPayoutStatus.PAID
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          row,
      };
    }

    if (
      row.status !==
        ContractSessionPayoutStatus.PROCESSING &&
      row.status !==
        ContractSessionPayoutStatus.FAILED
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PAYOUT_NOT_RECONCILABLE',

        message:
          'This payout movement is not waiting for provider reconciliation.',
      });
    }

    this.assertTransferExecutionEnabled();

    let transfer:
      any =
        null;

    if (
      row.providerTransferId
    ) {
      const response =
        await this.flutterwave
          .getTransfer(
            row.providerTransferId,
          );

      transfer =
        response.data;
    } else if (
      row.providerReference
    ) {
      transfer =
        await this.flutterwave
          .findTransferByReference(
            row.providerReference,
          );
    }

    const delegate =
      this.delegate(
        kind,
      );

    await delegate
      .update({
        where: {
          id:
            row.id,
        },

        data: {
          lastReconciledAt:
            new Date(),

          ...(
            transfer?.id
              ? {
                  provider:
                    TransactionProvider.FLUTTERWAVE,

                  providerTransferId:
                    String(
                      transfer.id,
                    ),
                }
              : {}
          ),
        },
      });

    if (!transfer) {
      return {
        success:
          true,

        pending:
          true,

        message:
          'Flutterwave has not returned a transfer for this payout reference yet.',

        data:
          await this.loadMovement(
            kind,
            row.id,
          ),
      };
    }

    return this.applyTransferStatus(
      kind,
      row.id,
      transfer,
    );
  }

  private async retryMovement(
    kind:
      MovementKind,

    id:
      string,
  ) {
    const current =
      await this.loadMovement(
        kind,
        id,
      );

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
      current.status !==
      ContractSessionPayoutStatus.FAILED
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PAYOUT_NOT_RETRYABLE',

        message:
          'Only a provider-confirmed failed payout can be retried.',
      });
    }

    /*
     * First re-check the old provider transfer. A late SUCCESSFUL response
     * wins over any retry.
     */
    const reconciled =
      await this.reconcileMovement(
        kind,
        id,
      );

    const afterReconcile =
      await this.loadMovement(
        kind,
        id,
      );

    if (
      afterReconcile.status !==
      ContractSessionPayoutStatus.FAILED
    ) {
      return reconciled;
    }

    const delegate =
      this.delegate(
        kind,
      );

    const retryReference =
      `${this.prefix(
        kind,
      )}-${id}-R${Date.now()}`;

    const reopened =
      await delegate
        .updateMany({
          where: {
            id,

            status:
              ContractSessionPayoutStatus.FAILED,
          },

          data: {
            status:
              ContractSessionPayoutStatus.PROCESSING,

            processingAt:
              new Date(),

            failedAt:
              null,

            failureReason:
              null,

            provider:
              TransactionProvider.FLUTTERWAVE,

            providerTransferId:
              null,

            providerReference:
              retryReference,

            transferClaimedAt:
              null,

            lastReconciledAt:
              null,
          },
        });

    if (
      reopened.count !==
      1
    ) {
      return {
        success:
          true,

        idempotent:
          true,

        data:
          await this.loadMovement(
            kind,
            id,
          ),
      };
    }

    return this.submitMovement(
      kind,
      id,
    );
  }

  private async applyTransferStatus(
    kind:
      MovementKind,

    id:
      string,

    transfer: {
      id:
        number;

      status:
        string;

      reference:
        string;

      complete_message?:
        string |
        null;

      amount?:
        number;

      currency?:
        string;
    },
  ) {
    const delegate =
      this.delegate(
        kind,
      );

    const current =
      await this.loadMovement(
        kind,
        id,
      );

    /*
     * PAID is monotonic and terminal here.
     */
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
      (
        current.providerReference &&
        providerReference !==
          current.providerReference
      ) ||
      providerCurrency !==
        String(
          current.currency,
        ).toUpperCase() ||
      !Number.isFinite(
        providerAmount,
      ) ||
      providerAmount !==
        Number(
          current.netPayoutAmount,
        )
    ) {
      throw new BadRequestException({
        code:
          'FLUTTERWAVE_TRANSFER_VERIFICATION_MISMATCH',

        message:
          'Flutterwave transfer verification did not match the expected payout reference, currency and amount.',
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

    if (
      providerStatus ===
      'SUCCESSFUL'
    ) {
      await delegate
        .updateMany({
          where: {
            id,

            status: {
              in: [
                ContractSessionPayoutStatus.PROCESSING,
                ContractSessionPayoutStatus.FAILED,
              ],
            },
          },

          data: {
            provider:
              TransactionProvider.FLUTTERWAVE,

            providerTransferId:
              String(
                transfer.id,
              ),

            providerReference:
              transfer.reference,

            status:
              ContractSessionPayoutStatus.PAID,

            paidAt:
              now,

            lastReconciledAt:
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

      await this.notifyPayoutStatusOnce(
        kind,
        id,
        ContractSessionPayoutStatus.PAID,
        null,
      );

      return {
        success:
          true,

        providerStatus,

        message:
          'Payout confirmed paid by Flutterwave.',

        data:
          await this.loadMovement(
            kind,
            id,
          ),
      };
    }

    if (
      providerStatus ===
      'FAILED'
    ) {
      /*
       * Only PROCESSING may progress to FAILED.
       * Never rewrite PAID or another historical state.
       */
      await delegate
        .updateMany({
          where: {
            id,

            status:
              ContractSessionPayoutStatus.PROCESSING,
          },

          data: {
            provider:
              TransactionProvider.FLUTTERWAVE,

            providerTransferId:
              String(
                transfer.id,
              ),

            providerReference:
              transfer.reference,

            status:
              ContractSessionPayoutStatus.FAILED,

            failedAt:
              now,

            lastReconciledAt:
              now,

            failureReason:
              transfer.complete_message ??
              'Flutterwave reported the payout transfer as failed.',
          },
        });

      await this.notifyPayoutStatusOnce(
        kind,
        id,
        ContractSessionPayoutStatus.FAILED,
        transfer.complete_message ??
          'Flutterwave reported the payout transfer as failed.',
      );

      return {
        success:
          true,

        providerStatus,

        message:
          'Flutterwave reported that the payout failed.',

        data:
          await this.loadMovement(
            kind,
            id,
          ),
      };
    }

    /*
     * Provider NEW/PENDING/etc. never downgrades a progressed local state.
     */
    await delegate
      .update({
        where: {
          id,
        },

        data: {
          provider:
            TransactionProvider.FLUTTERWAVE,

          providerTransferId:
            String(
              transfer.id,
            ),

          providerReference:
            transfer.reference,

          lastReconciledAt:
            now,
        },
      });

    return {
      success:
        true,

      pending:
        true,

      providerStatus,

      message:
        'Flutterwave is still processing this payout.',

      data:
        await this.loadMovement(
          kind,
          id,
        ),
    };
  }

  private async notifyPayoutStatusOnce(
    kind:
      MovementKind,

    id:
      string,

    status:
      ContractSessionPayoutStatus,

    failureReason:
      string | null,
  ) {
    try {
      const row =
        await this.loadMovement(
          kind,
          id,
        );

      const caretaker =
        await this.prisma
          .caretakerProfile
          .findUnique({
            where: {
              id:
                row.caretakerId,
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
        status ===
        ContractSessionPayoutStatus.PAID
          ? 'CONTRACT_PAYOUT_PAID'
          : `CONTRACT_PAYOUT_FAILED:${row.providerReference ?? id}`;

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
                id,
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
            status ===
            ContractSessionPayoutStatus.PAID
              ? 'Contract payout sent'
              : 'Contract payout needs attention',

          body:
            status ===
            ContractSessionPayoutStatus.PAID
              ? (
                  kind ===
                  'SUPPLEMENT'
                    ? 'Your supplemental contract payout has been confirmed paid.'
                    : 'Your contract payout has been confirmed paid.'
                )
              : (
                  failureReason ??
                  'Your contract payout could not be completed. CareTake will review it.'
                ),

          data: {
            event:
              status ===
              ContractSessionPayoutStatus.PAID
                ? 'CONTRACT_PAYOUT_PAID'
                : 'CONTRACT_PAYOUT_FAILED',

            movementKind:
              kind,

            providerReference:
              row.providerReference,
          },

          referenceType,

          referenceId:
            id,

          actionRequired:
            status ===
            ContractSessionPayoutStatus.FAILED,
        });
    } catch {
      /*
       * Provider reconciliation remains authoritative if a push or
       * in-app notification cannot be created.
       */
    }
  }

  private async hold(
    kind:
      MovementKind,

    id:
      string,

    reason:
      string,
  ) {
    const delegate =
      this.delegate(
        kind,
      );

    await delegate
      .updateMany({
        where: {
          id,

          status:
            ContractSessionPayoutStatus.PROCESSING,
        },

        data: {
          status:
            ContractSessionPayoutStatus.HELD,

          heldAt:
            new Date(),

          holdReason:
            reason,
        },
      });

    return {
      success:
        true,

      held:
        true,

      message:
        reason,

      data:
        await this.loadMovement(
          kind,
          id,
        ),
    };
  }

  private mobileMoneyCode(
    provider:
      MobileMoneyProvider,
  ) {
    switch (
      provider
    ) {
      case MobileMoneyProvider.MTN_MOMO:
        return 'MTN';

      case MobileMoneyProvider.AIRTEL_MONEY:
        return 'AIRTEL';

      default:
        throw new BadRequestException(
          'Unsupported Uganda Mobile Money provider',
        );
    }
  }

  private ugandaMobileNumber(
    raw:
      string,
  ) {
    const value =
      raw
        .trim()
        .replace(
          /[\s-]/g,
          '',
        )
        .replace(
          /^\+/,
          '',
        );

    if (
      /^256\d{9}$/.test(
        value,
      )
    ) {
      return value;
    }

    if (
      /^0\d{9}$/.test(
        value,
      )
    ) {
      return (
        '256' +
        value.slice(
          1,
        )
      );
    }

    if (
      /^\d{9}$/.test(
        value,
      )
    ) {
      return (
        '256' +
        value
      );
    }

    throw new BadRequestException({
      code:
        'UGANDA_MOBILE_NUMBER_INVALID',

      message:
        'The caretaker payout number is not a valid Ugandan Mobile Money number.',
    });
  }
}
