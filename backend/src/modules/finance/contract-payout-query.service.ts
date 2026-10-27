import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ContractSessionPayoutStatus,
  Role,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

@Injectable()
export class ContractPayoutQueryService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async listMyPayouts(
    userId:
      string,

    role:
      Role,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only caretakers can view contract payouts',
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
            id:
              true,
          },
        });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    const rows =
      await this.prisma
        .contractSessionPayout
        .findMany({
          where: {
            caretakerId:
              caretaker.id,
          },

          select: {
            id:
              true,

            contractId:
              true,

            contractSessionId:
              true,

            currency:
              true,

            baseGrossAmount:
              true,

            overtimeGrossAmount:
              true,

            grossAmount:
              true,

            caretakeFeePercent:
              true,

            caretakeFeeAmount:
              true,

            netPayoutAmount:
              true,

            status:
              true,

            earnedAt:
              true,

            processingAt:
              true,

            paidAt:
              true,

            failedAt:
              true,

            heldAt:
              true,

            failureReason:
              true,

            holdReason:
              true,

            createdAt:
              true,

            updatedAt:
              true,

            contract: {
              select: {
                id:
                  true,

                publicCode:
                  true,

                serviceType:
                  true,
              },
            },

            contractSession: {
              select: {
                id:
                  true,

                serviceDate:
                  true,

                scheduledStartAt:
                  true,

                scheduledEndAt:
                  true,

                isReliefCaretaker:
                  true,

                booking: {
                  select: {
                    id:
                      true,

                    publicCode:
                      true,
                  },
                },
              },
            },

            supplements: {
              select: {
                id:
                  true,

                currency:
                  true,

                grossAmount:
                  true,

                caretakeFeePercent:
                  true,

                caretakeFeeAmount:
                  true,

                netPayoutAmount:
                  true,

                reason:
                  true,

                status:
                  true,

                earnedAt:
                  true,

                processingAt:
                  true,

                paidAt:
                  true,

                failedAt:
                  true,

                heldAt:
                  true,

                failureReason:
                  true,

                holdReason:
                  true,

                createdAt:
                  true,

                updatedAt:
                  true,
              },

              orderBy: {
                createdAt:
                  'asc',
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

    const payouts =
      rows.map(
        row => {
          const supplementGross =
            row.supplements
              .reduce(
                (
                  sum,
                  supplement,
                ) =>
                  sum +
                  supplement
                    .grossAmount,
                0,
              );

          const supplementFees =
            row.supplements
              .reduce(
                (
                  sum,
                  supplement,
                ) =>
                  sum +
                  supplement
                    .caretakeFeeAmount,
                0,
              );

          const supplementNet =
            row.supplements
              .reduce(
                (
                  sum,
                  supplement,
                ) =>
                  sum +
                  supplement
                    .netPayoutAmount,
                0,
              );

          return {
            id:
              row.id,

            contractId:
              row.contractId,

            contractSessionId:
              row.contractSessionId,

            currency:
              row.currency,

            baseGrossAmount:
              row.baseGrossAmount,

            /*
             * Supplemental movements are currently late overtime,
             * therefore aggregate them into caretaker-facing overtime.
             */
            overtimeGrossAmount:
              row.overtimeGrossAmount +
              supplementGross,

            grossAmount:
              row.grossAmount +
              supplementGross,

            caretakeFeePercent:
              Number(
                row.caretakeFeePercent,
              ),

            caretakeFeeAmount:
              row.caretakeFeeAmount +
              supplementFees,

            netPayoutAmount:
              row.netPayoutAmount +
              supplementNet,

            status:
              row.status,

            earnedAt:
              row.earnedAt,

            processingAt:
              row.processingAt,

            paidAt:
              row.paidAt,

            failedAt:
              row.failedAt,

            heldAt:
              row.heldAt,

            failureReason:
              row.failureReason,

            holdReason:
              row.holdReason,

            createdAt:
              row.createdAt,

            updatedAt:
              row.updatedAt,

            contract:
              row.contract,

            session:
              row.contractSession,

            supplements:
              row.supplements.map(
                supplement => ({
                  ...supplement,

                  caretakeFeePercent:
                    Number(
                      supplement
                        .caretakeFeePercent,
                    ),
                }),
              ),
          };
        },
      );

    const allMovements =
      rows.flatMap(
        row => [
          {
            status:
              row.status,

            net:
              row.netPayoutAmount,
          },

          ...row.supplements.map(
            supplement => ({
              status:
                supplement.status,

              net:
                supplement
                  .netPayoutAmount,
            }),
          ),
        ],
      );

    const totals =
      payouts.reduce(
        (
          acc,
          payout,
        ) => {
          acc.baseGrossAmount +=
            payout.baseGrossAmount;

          acc.overtimeGrossAmount +=
            payout.overtimeGrossAmount;

          acc.grossAmount +=
            payout.grossAmount;

          acc.caretakeFeeAmount +=
            payout.caretakeFeeAmount;

          acc.netPayoutAmount +=
            payout.netPayoutAmount;

          return acc;
        },
        {
          baseGrossAmount:
            0,

          overtimeGrossAmount:
            0,

          grossAmount:
            0,

          caretakeFeeAmount:
            0,

          netPayoutAmount:
            0,

          paidAmount:
            0,

          pendingPayoutAmount:
            0,
        },
      );

    for (
      const movement of
        allMovements
    ) {
      if (
        movement.status ===
        ContractSessionPayoutStatus.PAID
      ) {
        totals.paidAmount +=
          movement.net;
      } else if (
        movement.status !==
        ContractSessionPayoutStatus.CANCELLED
      ) {
        totals.pendingPayoutAmount +=
          movement.net;
      }
    }

    const statusCounts:
      Record<
        string,
        number
      > =
        {};

    for (
      const row of
        rows
    ) {
      statusCounts[
        row.status
      ] =
        (
          statusCounts[
            row.status
          ] ??
          0
        ) +
        1;

      for (
        const supplement of
          row.supplements
      ) {
        const key =
          `SUPPLEMENT_${supplement.status}`;

        statusCounts[
          key
        ] =
          (
            statusCounts[
              key
            ] ??
            0
          ) +
          1;
      }
    }

    return {
      success:
        true,

      data: {
        currency:
          rows[0]
            ?.currency ??
          'UGX',

        completedSessionCount:
          rows.length,

        totals,

        statusCounts,

        payouts,
      },
    };
  }
}
