import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ContractOvertimeChargeStatus,
  ContractSessionPayoutStatus,
  ContractSessionStatus,
  Prisma,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

@Injectable()
export class ContractSessionPayoutService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async reconcile(
    contractSessionId:
      string,
  ) {
    const row =
      await this.prisma.contractSession.findUnique({
        where: {
          id:
            contractSessionId,
        },

        include: {
          contract: {
            include: {
              pricingSnapshot: {
                include: {
                  policy:
                    true,
                },
              },
            },
          },

          booking: {
            include: {
              session:
                true,
            },
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract session not found',
      );
    }

    if (
      row.status !==
      ContractSessionStatus.COMPLETED
    ) {
      return {
        success:
          true,

        skipped:
          true,

        reason:
          'CONTRACT_SESSION_NOT_COMPLETED',
      };
    }

    if (
      !row.assignedCaretakerId
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SESSION_CARETAKER_MISSING',

        message:
          'The completed contract session has no assigned caretaker.',
      });
    }

    const liveSession =
      row.booking?.session;

    if (!liveSession) {
      throw new BadRequestException({
        code:
          'CONTRACT_LIVE_SESSION_MISSING',

        message:
          'The completed contract occurrence has no live session record.',
      });
    }

    if (
      liveSession.actualWorkedSeconds ==
      null
    ) {
      throw new BadRequestException({
        code:
          'ACTUAL_CARE_DURATION_UNAVAILABLE',

        message:
          'Actual worked time has not been finalized for this contract session.',
      });
    }

    const snapshot =
      row.contract
        .pricingSnapshot;

    if (!snapshot) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_SNAPSHOT_MISSING',

        message:
          'The contract pricing snapshot is missing.',
      });
    }

    const policy =
      snapshot.policy;

    const details =
      this.objectValue(
        snapshot.calculationDetails,
      );

    const weeklyRate =
      Number(
        details.weeklyRate,
      );

    const expectedDaysPerWeek =
      Number(
        details.expectedDaysPerWeek,
      );

    if (
      !Number.isFinite(
        weeklyRate,
      ) ||
      weeklyRate <=
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_WEEKLY_RATE_MISSING',

        message:
          'The agreed weekly contract rate is missing.',
      });
    }

    if (
      !Number.isInteger(
        expectedDaysPerWeek,
      ) ||
      expectedDaysPerWeek <=
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_FREQUENCY_MISSING',

        message:
          'The agreed weekly contract frequency is missing.',
      });
    }

    const actualMinutes =
      Math.max(
        0,
        liveSession
          .actualWorkedSeconds /
          60,
      );

    const requestedMinutes =
      Math.max(
        1,
        Math.round(
          (
            row.scheduledEndAt.getTime() -
            row.scheduledStartAt.getTime()
          ) /
            60_000,
        ),
      );

    const normalPaidMinutes =
      this.positiveInt(
        policy.normalPaidDailyMinutes,
        'normalPaidDailyMinutes',
      );

    const freeThresholdMinutes =
      this.positiveInt(
        policy.freeDailyThresholdMinutes,
        'freeDailyThresholdMinutes',
      );

    const overtimeHourlyRate =
      Number(
        policy.contractOvertimeHourlyRate ??
        0,
      );

    if (
      freeThresholdMinutes <
      normalPaidMinutes
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_FREE_THRESHOLD_INVALID',

        message:
          'The free contract-care threshold cannot be below the normal paid threshold.',
      });
    }

    if (
      !Number.isFinite(
        overtimeHourlyRate,
      ) ||
      overtimeHourlyRate <
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OVERTIME_RATE_INVALID',

        message:
          'The contract overtime rate is invalid.',
      });
    }

    /*
     * Contract overtime rule:
     *
     * A caretaker is normally paid for the care duration requested
     * by the client.
     *
     * The special free extension applies ONLY when the requested
     * session reaches the normal paid-day duration.
     *
     * With the current policy:
     *
     * normalPaidMinutes     = 480 (8h)
     * freeThresholdMinutes  = 540 (9h)
     *
     * Examples:
     *
     * requested 4h:
     *   worked 4h   -> no overtime
     *   worked 5h   -> 1h overtime
     *
     * requested 8h:
     *   worked 8h20 -> no overtime
     *   worked 9h   -> no overtime
     *   worked 9h20 -> 20m overtime
     *
     * requested 8h30:
     *   worked 8h30 -> no overtime
     *   worked 9h   -> 30m overtime
     *
     * Therefore the policy free threshold is used only when the
     * requested duration exactly equals the normal paid duration.
     * Otherwise overtime begins after the requested duration.
     */
    const billableStartMinutes =
      requestedMinutes ===
      normalPaidMinutes
        ? Math.max(
            requestedMinutes,
            freeThresholdMinutes,
          )
        : requestedMinutes;

    const billableMinutes =
      Math.max(
        0,
        Math.ceil(
          actualMinutes -
          billableStartMinutes,
        ),
      );

    const overtimeAmount =
      billableMinutes >
        0
        ? Math.round(
            overtimeHourlyRate *
            (
              billableMinutes /
              60
            ),
          )
        : 0;

    /*
     * Existing agreed contract occurrence value.
     *
     * Do not price this from actual duration.
     * Contract base pricing is occurrence-based under the frozen
     * weekly agreement.
     */
    /*
     * CARETAKE_EXACT_CONTRACT_APPORTIONMENT_V1
     *
     * Never independently round weeklyRate / expectedDaysPerWeek.
     * Instead determine the authoritative Monday-Sunday occurrence set,
     * calculate that week's prorated total once, then distribute its
     * integer remainder deterministically across those occurrences.
     */
    const weekStart =
      new Date(
        row.serviceDate,
      );

    const mondayOffset =
      (
        weekStart.getUTCDay() +
        6
      ) % 7;

    weekStart.setUTCDate(
      weekStart.getUTCDate() -
        mondayOffset,
    );

    weekStart.setUTCHours(
      0,
      0,
      0,
      0,
    );

    const weekEnd =
      new Date(
        weekStart,
      );

    weekEnd.setUTCDate(
      weekEnd.getUTCDate() +
        7,
    );

    const weekOccurrences =
      await this.prisma
        .contractSession
        .findMany({
          where: {
            contractId:
              row.contractId,

            serviceDate: {
              gte:
                weekStart,

              lt:
                weekEnd,
            },
          },

          select: {
            id:
              true,

            serviceDate:
              true,
          },

          orderBy: [
            {
              serviceDate:
                'asc',
            },

            {
              id:
                'asc',
            },
          ],
        });

    const occurrenceIndex =
      weekOccurrences
        .findIndex(
          occurrence =>
            occurrence.id ===
            row.id,
        );

    if (
      occurrenceIndex <
        0 ||
      weekOccurrences.length ===
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PAYOUT_OCCURRENCE_ALLOCATION_FAILED',

        message:
          'The completed contract occurrence could not be allocated to its billing week.',
      });
    }

    const weeklyOccurrenceTotal =
      Math.round(
        (
          weeklyRate *
          weekOccurrences.length
        ) /
          expectedDaysPerWeek,
      );

    const allocationFloor =
      Math.floor(
        weeklyOccurrenceTotal /
          weekOccurrences.length,
      );

    const allocationRemainder =
      weeklyOccurrenceTotal -
      allocationFloor *
        weekOccurrences.length;

    const baseGrossAmount =
      allocationFloor +
      (
        occurrenceIndex <
        allocationRemainder
          ? 1
          : 0
      );

    const caretakeFeePercent =
      Number(
        policy.commissionPercent ??
        0,
      );

    if (
      !Number.isFinite(
        caretakeFeePercent,
      ) ||
      caretakeFeePercent <
        0 ||
      caretakeFeePercent >
        100
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_COMMISSION_INVALID',

        message:
          'The contract commission percentage is invalid.',
      });
    }

    const now =
      new Date();

    /*
     * Overtime belongs to the caretaker economically only after
     * CareTake has actually received that overtime payment.
     *
     * Base session earnings are never blocked by unpaid overtime.
     */
    const existingOvertimeCharge =
      await this.prisma.contractOvertimeCharge.findUnique({
        where: {
          contractSessionId:
            row.id,
        },
      });

    const overtimeAlreadyPaid =
      overtimeAmount > 0 &&
      existingOvertimeCharge?.status ===
        ContractOvertimeChargeStatus.PAID &&
      existingOvertimeCharge.amountPaid >=
        overtimeAmount;

    const payableOvertimeAmount =
      overtimeAlreadyPaid
        ? overtimeAmount
        : 0;

    const grossAmount =
      baseGrossAmount +
      payableOvertimeAmount;

    const caretakeFeeAmount =
      Math.round(
        grossAmount *
        (
          caretakeFeePercent /
          100
        ),
      );

    const netPayoutAmount =
      Math.max(
        0,
        grossAmount -
        caretakeFeeAmount,
      );

    const result =
      await this.prisma.$transaction(
        async (
          tx,
        ) => {
          const overtimeCharge =
            await tx
              .contractOvertimeCharge
              .upsert({
                where: {
                  contractSessionId:
                    row.id,
                },

                create: {
                  contractId:
                    row.contractId,

                  contractSessionId:
                    row.id,

                  currency:
                    snapshot.currency,

                  requestedMinutes,

                  normalPaidMinutes,

                  freeThresholdMinutes,

                  billableMinutes,

                  overtimeHourlyRate:
                    Math.round(
                      overtimeHourlyRate,
                    ),

                  amountDue:
                    overtimeAmount,

                  amountPaid:
                    0,

                  status:
                    overtimeAmount >
                    0
                      ? ContractOvertimeChargeStatus.PAYMENT_REQUIRED
                      : ContractOvertimeChargeStatus.NOT_REQUIRED,

                  paymentRequiredAt:
                    overtimeAmount >
                    0
                      ? now
                      : null,
                },

                update: {
                  requestedMinutes,

                  normalPaidMinutes,

                  freeThresholdMinutes,

                  billableMinutes,

                  overtimeHourlyRate:
                    Math.round(
                      overtimeHourlyRate,
                    ),

                  amountDue:
                    overtimeAmount,

                  /*
                   * Never reopen a charge that CareTake has
                   * already confirmed as paid.
                   */
                  status:
                    overtimeAlreadyPaid
                      ? ContractOvertimeChargeStatus.PAID
                      : overtimeAmount > 0
                        ? ContractOvertimeChargeStatus.PAYMENT_REQUIRED
                        : ContractOvertimeChargeStatus.NOT_REQUIRED,

                  paymentRequiredAt:
                    overtimeAlreadyPaid
                      ? existingOvertimeCharge?.paymentRequiredAt ??
                        now
                      : overtimeAmount > 0
                        ? existingOvertimeCharge?.paymentRequiredAt ??
                          now
                        : null,
                },
              });

          /*
           * CARETAKE_MONOTONIC_CONTRACT_PAYOUT_V1
           *
           * Financial reconciliation may refresh an unsubmitted payout,
           * but it must never rewrite a payout that has already progressed
           * into provider processing, hold/failure handling, or PAID.
           */
          const existingPayout =
            await tx
              .contractSessionPayout
              .findUnique({
                where: {
                  contractSessionId:
                    row.id,
                },
              });

          let payout;

          if (!existingPayout) {
            payout =
              await tx
                .contractSessionPayout
                .create({
                  data: {
                    contractId:
                      row.contractId,

                    contractSessionId:
                      row.id,

                    caretakerId:
                      row.assignedCaretakerId!,

                    currency:
                      snapshot.currency,

                    baseGrossAmount,

                    overtimeGrossAmount:
                      payableOvertimeAmount,

                    grossAmount,

                    caretakeFeePercent:
                      new Prisma.Decimal(
                        caretakeFeePercent,
                      ),

                    caretakeFeeAmount,

                    netPayoutAmount,

                    status:
                      ContractSessionPayoutStatus.EARNED,

                    earnedAt:
                      now,
                  },
                });
          } else if (
            new Set<ContractSessionPayoutStatus>([
              ContractSessionPayoutStatus.PENDING,
              ContractSessionPayoutStatus.EARNED,
            ]).has(
              existingPayout.status,
            )
          ) {
            payout =
              await tx
                .contractSessionPayout
                .update({
                  where: {
                    id:
                      existingPayout.id,
                  },

                  data: {
                    caretakerId:
                      row.assignedCaretakerId!,

                    baseGrossAmount,

                    overtimeGrossAmount:
                      payableOvertimeAmount,

                    grossAmount,

                    caretakeFeePercent:
                      new Prisma.Decimal(
                        caretakeFeePercent,
                      ),

                    caretakeFeeAmount,

                    netPayoutAmount,

                    status:
                      ContractSessionPayoutStatus.EARNED,

                    earnedAt:
                      existingPayout.earnedAt ??
                      now,
                  },
                });
          } else {
            /*
             * PROCESSING / PAID / FAILED / HELD / CANCELLED are historical
             * money states. Reconciliation must not downgrade or silently
             * rewrite their authorized amount.
             */
            payout =
              existingPayout;
          }

          return {
            overtimeCharge,
            payout,
          };
        },
      );

    return {
      success:
        true,

      data: {
        contractSessionId:
          row.id,

        caretakerId:
          row.assignedCaretakerId,

        requestedMinutes,

        actualMinutes:
          Math.round(
            actualMinutes,
          ),

        normalPaidMinutes,

        freeThresholdMinutes,

        billableMinutes,

        overtimeAmount,

        overtimePaid:
          overtimeAlreadyPaid,

        overtimeIncludedInPayout:
          payableOvertimeAmount,

        overtimePendingPayment:
          Math.max(
            0,
            overtimeAmount -
            payableOvertimeAmount,
          ),

        baseGrossAmount,

        grossAmount,

        caretakeFeePercent,

        caretakeFeeAmount,

        netPayoutAmount,

        overtimeCharge:
          result.overtimeCharge,

        payout:
          result.payout,
      },
    };
  }

  private positiveInt(
    value:
      number,
    field:
      string,
  ) {
    const parsed =
      Number(
        value,
      );

    if (
      !Number.isInteger(
        parsed,
      ) ||
      parsed <=
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_POLICY_INVALID',

        message:
          `Pricing policy field ${field} is invalid.`,
      });
    }

    return parsed;
  }

  private objectValue(
    value:
      Prisma.JsonValue |
      null |
      undefined,
  ): Record<
    string,
    unknown
  > {
    if (
      !value ||
      typeof value !==
        'object' ||
      Array.isArray(
        value,
      )
    ) {
      return {};
    }

    return value as Record<
      string,
      unknown
    >;
  }
}
