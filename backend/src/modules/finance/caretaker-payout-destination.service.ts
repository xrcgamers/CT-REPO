// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
// CARETAKE_PAYOUT_CADENCE_PHASE_A_V1
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  CaretakerPayoutCadence,
  CaretakerPayoutDestinationStatus,
  CaretakerPayoutMethodType,
  Role,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

import {
  FlutterwaveClient,
} from './flutterwave/flutterwave.client';

import {
  UpsertCaretakerPayoutDestinationDto,
} from './dto/upsert-caretaker-payout-destination.dto';

@Injectable()
export class CaretakerPayoutDestinationService {
  constructor(
    private readonly prisma:
      PrismaService,

    private readonly flutterwave:
      FlutterwaveClient,
  ) {}

  /*
   * CARETAKE_PAYOUT_CADENCE_PHASE_A_V1
   *
   * This stores only the caretaker preference.
   * Phase B will enforce release eligibility.
   */
  async getCadence(
    userId: string,
    role: Role,
  ) {
    const caretaker =
      await this.assertCaretaker(
        userId,
        role,
      );

    const row =
      await this.prisma
        .caretakerProfile
        .findUnique({
          where: {
            id:
              caretaker.id,
          },

          select: {
            payoutCadence:
              true,
          },
        });

    if (!row) {
      throw new NotFoundException(
        'Caretaker profile not found.',
      );
    }

    return {
      success:
        true,

      data: {
        payoutCadence:
          row.payoutCadence,
      },
    };
  }

  async updateCadence(
    userId: string,
    role: Role,
    payoutCadence:
      CaretakerPayoutCadence,
  ) {
    const caretaker =
      await this.assertCaretaker(
        userId,
        role,
      );

    const row =
      await this.prisma
        .caretakerProfile
        .update({
          where: {
            id:
              caretaker.id,
          },

          data: {
            payoutCadence,
          },

          select: {
            payoutCadence:
              true,
          },
        });

    return {
      success:
        true,

      message:
        payoutCadence ===
        CaretakerPayoutCadence.AFTER_EACH_SESSION
          ? 'Payout preference set to after each completed session.'
          : 'Payout preference set to weekly.',

      data:
        row,
    };
  }

  async listUgandaBanks(
    userId:
      string,

    role:
      Role,
  ) {
    await this.assertCaretaker(
      userId,
      role,
    );

    const rows =
      await this.flutterwave
        .getBanks(
          'UG',
        );

    const data =
      rows
        .filter(
          row => {
            const providerType =
              String(
                row.provider_type ??
                '',
              )
                .trim()
                .toLowerCase();

            return (
              !providerType ||
              providerType.includes(
                'bank',
              )
            );
          },
        )
        .map(
          row => ({
            id:
              String(
                row.id,
              ),

            code:
              String(
                row.code ??
                '',
              ).trim(),

            name:
              String(
                row.name ??
                '',
              ).trim(),

            hasBranches:
              row.has_branches !==
              false,
          }),
        )
        .filter(
          row =>
            Boolean(
              row.code &&
              row.name,
            ),
        )
        .sort(
          (a, b) =>
            a.name.localeCompare(
              b.name,
            ),
        );

    return {
      success:
        true,

      data,
    };
  }

  async listUgandaBankBranches(
    userId:
      string,

    role:
      Role,

    bankId:
      string,
  ) {
    await this.assertCaretaker(
      userId,
      role,
    );

    if (
      !/^\d+$/.test(
        bankId,
      )
    ) {
      throw new BadRequestException(
        'A valid Flutterwave bank ID is required.',
      );
    }

    const rows =
      await this.flutterwave
        .getBankBranches(
          bankId,
        );

    const data =
      rows
        .map(
          row => ({
            id:
              String(
                row.id ??
                row.branch_code ??
                row.code ??
                '',
              ),

            code:
              String(
                row.branch_code ??
                row.code ??
                '',
              ).trim(),

            name:
              String(
                row.branch_name ??
                row.name ??
                '',
              ).trim(),
          }),
        )
        .filter(
          row =>
            Boolean(
              row.code &&
              row.name,
            ),
        )
        .sort(
          (a, b) =>
            a.name.localeCompare(
              b.name,
            ),
        );

    return {
      success:
        true,

      data,
    };
  }

  async listMine(
    userId: string,
    role: Role,
  ) {
    const caretaker =
      await this.assertCaretaker(
        userId,
        role,
      );

    const rows =
      await this.prisma
        .caretakerPayoutDestination
        .findMany({
          where: {
            caretakerId:
              caretaker.id,
          },

          orderBy: [
            {
              isDefault:
                'desc',
            },

            {
              createdAt:
                'desc',
            },
          ],
        });

    return {
      success:
        true,

      data:
        rows,
    };
  }

  async getDefault(
    userId: string,
    role: Role,
  ) {
    const caretaker =
      await this.assertCaretaker(
        userId,
        role,
      );

    const row =
      await this.prisma
        .caretakerPayoutDestination
        .findFirst({
          where: {
            caretakerId:
              caretaker.id,

            isDefault:
              true,

            status: {
              not:
                CaretakerPayoutDestinationStatus.DISABLED,
            },
          },

          orderBy: {
            updatedAt:
              'desc',
          },
        });

    return {
      success:
        true,

      data:
        row,
    };
  }

  async upsertDefault(
    userId: string,
    role: Role,
    dto:
      UpsertCaretakerPayoutDestinationDto,
  ) {
    const caretaker =
      await this.assertCaretaker(
        userId,
        role,
      );

    const normalized =
      this.normalize(
        dto,
      );

    const existing =
      await this.prisma
        .caretakerPayoutDestination
        .findFirst({
          where: {
            caretakerId:
              caretaker.id,

            isDefault:
              true,

            status: {
              not:
                CaretakerPayoutDestinationStatus.DISABLED,
            },
          },
        });

    const result =
      await this.prisma.$transaction(
        async tx => {
          await tx
            .caretakerPayoutDestination
            .updateMany({
              where: {
                caretakerId:
                  caretaker.id,

                isDefault:
                  true,
              },

              data: {
                isDefault:
                  false,
              },
            });

          /*
           * Any edited destination must be reverified.
           *
           * Never preserve ACTIVE after account/number changes.
           */
          if (existing) {
            return tx
              .caretakerPayoutDestination
              .update({
                where: {
                  id:
                    existing.id,
                },

                data: {
                  ...normalized,

                  isDefault:
                    true,

                  status:
                    CaretakerPayoutDestinationStatus
                      .PENDING_VERIFICATION,

                  verifiedAt:
                    null,

                  rejectedAt:
                    null,

                  rejectionReason:
                    null,

                  disabledAt:
                    null,
                },
              });
          }

          return tx
            .caretakerPayoutDestination
            .create({
              data: {
                caretakerId:
                  caretaker.id,

                ...normalized,

                isDefault:
                  true,

                status:
                  CaretakerPayoutDestinationStatus
                    .PENDING_VERIFICATION,
              },
            });
        },
      );

    return {
      success:
        true,

      message:
        'Payout destination saved and is waiting for CareTake verification.',

      data:
        result,
    };
  }

  async disableDefault(
    userId: string,
    role: Role,
  ) {
    const caretaker =
      await this.assertCaretaker(
        userId,
        role,
      );

    const existing =
      await this.prisma
        .caretakerPayoutDestination
        .findFirst({
          where: {
            caretakerId:
              caretaker.id,

            isDefault:
              true,

            status: {
              not:
                CaretakerPayoutDestinationStatus.DISABLED,
            },
          },
        });

    if (!existing) {
      throw new NotFoundException(
        'No payout destination is configured.',
      );
    }

    const updated =
      await this.prisma
        .caretakerPayoutDestination
        .update({
          where: {
            id:
              existing.id,
          },

          data: {
            isDefault:
              false,

            status:
              CaretakerPayoutDestinationStatus.DISABLED,

            disabledAt:
              new Date(),
          },
        });

    return {
      success:
        true,

      data:
        updated,
    };
  }

  private async assertCaretaker(
    userId: string,
    role: Role,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only caretakers can manage payout destinations.',
      );
    }

    const caretaker =
      await this.prisma
        .caretakerProfile
        .findUnique({
          where: {
            userId,
          },

          select: {
            id: true,
          },
        });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found.',
      );
    }

    return caretaker;
  }

  private normalize(
    dto:
      UpsertCaretakerPayoutDestinationDto,
  ) {
    if (
      dto.type ===
      CaretakerPayoutMethodType.MOBILE_MONEY
    ) {
      if (
        !dto.mobileMoneyProvider ||
        !dto.mobileMoneyNumber ||
        !dto.mobileMoneyName
      ) {
        throw new BadRequestException(
          'Mobile Money provider, number and account name are required.',
        );
      }

      return {
        type:
          CaretakerPayoutMethodType.MOBILE_MONEY,

        currency:
          'UGX',

        mobileMoneyProvider:
          dto.mobileMoneyProvider,

        mobileMoneyNumber:
          dto.mobileMoneyNumber
            .replace(
              /\s+/g,
              '',
            )
            .trim(),

        mobileMoneyName:
          dto.mobileMoneyName
            .trim(),

        bankName:
          null,

        bankCode:
          null,

        bankBranchCode:
          null,

        bankAccountNumber:
          null,

        bankAccountName:
          null,
      };
    }

    if (
      dto.type ===
      CaretakerPayoutMethodType.BANK
    ) {
      if (
        !dto.bankName ||
        !dto.bankCode ||
        !dto.bankBranchCode ||
        !dto.bankAccountNumber ||
        !dto.bankAccountName
      ) {
        throw new BadRequestException(
          'Bank name, bank code, branch code, account number and account name are required.',
        );
      }

      return {
        type:
          CaretakerPayoutMethodType.BANK,

        currency:
          'UGX',

        mobileMoneyProvider:
          null,

        mobileMoneyNumber:
          null,

        mobileMoneyName:
          null,

        bankName:
          dto.bankName
            .trim(),

        bankCode:
          dto.bankCode
            .trim(),

        bankBranchCode:
          dto.bankBranchCode
            .trim(),

        bankAccountNumber:
          dto.bankAccountNumber
            .replace(
              /\s+/g,
              '',
            )
            .trim(),

        bankAccountName:
          dto.bankAccountName
            .trim(),
      };
    }

    throw new BadRequestException(
      'Unsupported payout method.',
    );
  }
}
