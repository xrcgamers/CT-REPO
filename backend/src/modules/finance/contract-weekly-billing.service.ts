import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import {
  ContractBillingPeriodStatus,
  ContractSessionStatus,
  Prisma,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

const UGANDA_OFFSET_MS =
  3 * 60 * 60 * 1000;

const DAY_MS =
  24 * 60 * 60 * 1000;

const WEEK_MS =
  7 * DAY_MS;

const TERMINAL_STATUSES =
  new Set<ContractSessionStatus>([
    ContractSessionStatus.COMPLETED,
    ContractSessionStatus.CANCELLED_BY_CLIENT,
    ContractSessionStatus.SERVICE_FAILURE,
  ]);

type BillingSlice = {
  contractSessionId: string;
  caretakerId: string | null;

  serviceDate: Date;

  segmentStartAt: Date;
  segmentEndAt: Date;

  minutes: number;

  rawAmount: number;

  sessionStatus:
    ContractSessionStatus;

  chargeReason:
    string | null;
};

@Injectable()
export class ContractWeeklyBillingService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async reconcileContract(
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },

        include: {
          pricingSnapshot: {
            include: {
              policy: true,
            },
          },

          sessions: {
            orderBy: {
              scheduledStartAt:
                'asc',
            },

            select: {
              id: true,

              serviceDate:
                true,

              scheduledStartAt:
                true,

              scheduledEndAt:
                true,

              assignedCaretakerId:
                true,

              status:
                true,

              failureReason:
                true,
            },
          },
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    const snapshot =
      contract.pricingSnapshot;

    if (!snapshot) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_SNAPSHOT_MISSING',

        message:
          'Contract billing cannot be calculated because its pricing snapshot is missing.',
      });
    }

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
      weeklyRate <= 0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_WEEKLY_RATE_MISSING',

        message:
          'The agreed contract weekly rate is missing from the pricing snapshot.',
      });
    }

    if (
      !Number.isInteger(
        expectedDaysPerWeek,
      ) ||
      expectedDaysPerWeek <= 0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_WEEKLY_FREQUENCY_MISSING',

        message:
          'The agreed contract weekly frequency is missing from the pricing snapshot.',
      });
    }

    const singleShiftThresholdMinutes =
      this.singleShiftThreshold(
        snapshot.policy
          .normalPaidDailyMinutes,
      );

    const paymentDueDays =
      this.contractPaymentDueDays(
        snapshot.policy
          .financeSettlementRules,
      );

    const occurrenceAmount =
      weeklyRate /
      expectedDaysPerWeek;

    const slices:
      BillingSlice[] = [];

    for (
      const session of
        contract.sessions
    ) {
      slices.push(
        ...this.sessionSlices(
          session,
          occurrenceAmount,
          singleShiftThresholdMinutes,
        ),
      );
    }

    const groups =
      new Map<
        string,
        {
          weekStart: Date;
          slices: BillingSlice[];
        }
      >();

    for (
      const slice of
        slices
    ) {
      const weekStart =
        this.weekStart(
          slice.segmentStartAt,
        );

      const key =
        weekStart.toISOString();

      const existing =
        groups.get(
          key,
        );

      if (existing) {
        existing.slices.push(
          slice,
        );
      } else {
        groups.set(
          key,
          {
            weekStart,
            slices: [
              slice,
            ],
          },
        );
      }
    }

    const orderedGroups =
      [...groups.values()]
        .sort(
          (
            left,
            right,
          ) =>
            left.weekStart.getTime() -
            right.weekStart.getTime(),
        );

    const contractStartInstant =
      this.contractDateKeyToInstant(
        contract.startDate,
      );

    const firstContractWeek =
      this.weekStart(
        contractStartInstant,
      );

    let createdPeriods =
      0;

    let recalculatedPeriods =
      0;

    let finalizedPeriods =
      0;

    for (
      const group of
        orderedGroups
    ) {
      const periodNumber =
        Math.floor(
          (
            group.weekStart.getTime() -
            firstContractWeek.getTime()
          ) /
            WEEK_MS,
        ) +
        1;

      const periodEnd =
        new Date(
          group.weekStart.getTime() +
            WEEK_MS -
            1,
        );

      let period =
        await this.prisma
          .contractBillingPeriod
          .findUnique({
            where: {
              contractId_periodStart: {
                contractId:
                  contract.id,

                periodStart:
                  group.weekStart,
              },
            },
          });

      if (!period) {
        period =
          await this.prisma
            .contractBillingPeriod
            .create({
              data: {
                contractId:
                  contract.id,

                periodNumber,

                periodStart:
                  group.weekStart,

                periodEnd,

                status:
                  ContractBillingPeriodStatus.OPEN,

                baseAmount:
                  0,

                creditAmount:
                  0,

                amountDue:
                  0,

                amountConfirmedReceived:
                  0,

                outstandingAmount:
                  0,

                dueAt:
                  null,
              },
            });

        createdPeriods +=
          1;
      }

      if (
        period.status !==
        ContractBillingPeriodStatus.OPEN
      ) {
        continue;
      }

      const apportioned =
        this.apportionAmounts(
          group.slices,
        );

      await this.prisma.$transaction(
        async (tx) => {
          await tx
            .contractBillingAllocation
            .deleteMany({
              where: {
                contractBillingPeriodId:
                  period.id,
              },
            });

          for (
            const item of
              apportioned
          ) {
            const chargeable =
              item.slice
                .sessionStatus ===
              ContractSessionStatus.COMPLETED;

            await tx
              .contractBillingAllocation
              .create({
                data: {
                  contractBillingPeriodId:
                    period.id,

                  contractSessionId:
                    item.slice
                      .contractSessionId,

                  caretakerId:
                    item.slice
                      .caretakerId,

                  serviceDate:
                    item.slice
                      .serviceDate,

                  segmentStartAt:
                    item.slice
                      .segmentStartAt,

                  segmentEndAt:
                    item.slice
                      .segmentEndAt,

                  allocatedMinutes:
                    Math.max(
                      1,
                      Math.round(
                        item.slice
                          .minutes,
                      ),
                    ),

                  plannedAmount:
                    item.amount,

                  chargeableAmount:
                    chargeable
                      ? item.amount
                      : 0,

                  chargeable,

                  chargeReason:
                    item.slice
                      .chargeReason,

                  sessionStatus:
                    item.slice
                      .sessionStatus,
                },
              });
          }

          const allTerminal =
            group.slices.every(
              (
                slice,
              ) =>
                TERMINAL_STATUSES.has(
                  slice.sessionStatus,
                ),
            );

          const totalPlanned =
            apportioned.reduce(
              (
                total,
                item,
              ) =>
                total +
                item.amount,
              0,
            );

          const totalChargeable =
            apportioned.reduce(
              (
                total,
                item,
              ) =>
                total +
                (
                  item.slice
                    .sessionStatus ===
                  ContractSessionStatus.COMPLETED
                    ? item.amount
                    : 0
                ),
              0,
            );

          if (
            !allTerminal
          ) {
            await tx
              .contractBillingPeriod
              .update({
                where: {
                  id:
                    period.id,
                },

                data: {
                  baseAmount:
                    totalPlanned,

                  amountDue:
                    0,

                  outstandingAmount:
                    0,

                  readyAt:
                    null,

                  closedAt:
                    null,

                  dueAt:
                    null,

                  status:
                    ContractBillingPeriodStatus.OPEN,
                },
              });

            return;
          }

          const now =
            new Date();

          const amountDue =
            Math.max(
              0,
              totalChargeable -
              period.creditAmount,
            );

          const outstandingAmount =
            Math.max(
              0,
              amountDue -
              period
                .amountConfirmedReceived,
            );

          const status =
            outstandingAmount ===
            0
              ? ContractBillingPeriodStatus.PAID
              : period
                    .amountConfirmedReceived >
                  0
                ? ContractBillingPeriodStatus.PARTIALLY_PAID
                : ContractBillingPeriodStatus.READY_FOR_PAYMENT;

          const dueAt =
            new Date(
              now.getTime() +
                paymentDueDays *
                  DAY_MS,
            );

          await tx
            .contractBillingPeriod
            .update({
              where: {
                id:
                  period.id,
              },

              data: {
                baseAmount:
                  totalChargeable,

                amountDue,

                outstandingAmount,

                readyAt:
                  now,

                closedAt:
                  now,

                dueAt,

                status,
              },
            });
        },
      );

      recalculatedPeriods +=
        1;

      if (
        group.slices.every(
          (
            slice,
          ) =>
            TERMINAL_STATUSES.has(
              slice.sessionStatus,
            ),
        )
      ) {
        finalizedPeriods +=
          1;
      }
    }

    return {
      success: true,

      data: {
        contractId:
          contract.id,

        pricingPolicyVersion:
          snapshot.policy
            .version,

        weeklyRate,

        expectedDaysPerWeek,

        singleShiftThresholdMinutes,

        paymentDueDays,

        createdPeriods,

        recalculatedPeriods,

        finalizedPeriods,
      },
    };
  }

  private sessionSlices(
    session: {
      id: string;

      serviceDate:
        Date;

      scheduledStartAt:
        Date;

      scheduledEndAt:
        Date;

      assignedCaretakerId:
        string | null;

      status:
        ContractSessionStatus;

      failureReason:
        string | null;
    },

    occurrenceAmount:
      number,

    _singleShiftThresholdMinutes:
      number,
  ): BillingSlice[] {
    const start =
      session.scheduledStartAt;

    const end =
      session.scheduledEndAt;

    const durationMs =
      end.getTime() -
      start.getTime();

    if (
      durationMs <=
      0
    ) {
      return [];
    }

    const totalMinutes =
      durationMs /
      60_000;

    const chargeReason =
      session.status ===
      ContractSessionStatus.COMPLETED
        ? 'COMPLETED'
        : session.failureReason ??
          session.status;

    /*
     * CONTRACT FINANCE INVARIANT
     *
     * One ContractSession is one financial occurrence.
     *
     * Crossing Uganda midnight does NOT create another
     * contract day, billing occurrence, or caretaker earning.
     *
     * The occurrence keeps the frozen contract allocation.
     * Any care beyond the included session duration is handled
     * separately by ContractOvertimeCharge.
     *
     * This also prevents an 8-hour / overnight session from
     * being proportionally split between calendar dates.
     */
    return [
      {
        contractSessionId:
          session.id,

        caretakerId:
          session.assignedCaretakerId,

        serviceDate:
          session.serviceDate,

        segmentStartAt:
          start,

        segmentEndAt:
          end,

        minutes:
          totalMinutes,

        rawAmount:
          occurrenceAmount,

        sessionStatus:
          session.status,

        chargeReason,
      },
    ];
  }

  private apportionAmounts(
    slices:
      BillingSlice[],
  ) {
    const base =
      slices.map(
        (
          slice,
          index,
        ) => {
          const floor =
            Math.floor(
              slice.rawAmount,
            );

          return {
            index,
            slice,
            amount:
              floor,

            fraction:
              slice.rawAmount -
              floor,
          };
        },
      );

    const target =
      Math.round(
        slices.reduce(
          (
            total,
            slice,
          ) =>
            total +
            slice.rawAmount,
          0,
        ),
      );

    let allocated =
      base.reduce(
        (
          total,
          item,
        ) =>
          total +
          item.amount,
        0,
      );

    const remainderOrder =
      [...base]
        .sort(
          (
            left,
            right,
          ) =>
            right.fraction -
              left.fraction ||
            left.index -
              right.index,
        );

    let pointer =
      0;

    while (
      allocated <
      target &&
      remainderOrder.length >
      0
    ) {
      remainderOrder[
        pointer %
          remainderOrder.length
      ].amount +=
        1;

      allocated +=
        1;

      pointer +=
        1;
    }

    return base;
  }

  private singleShiftThreshold(
    value:
      number,
  ) {
    const configured =
      Number(
        value,
      );

    if (
      !Number.isInteger(
        configured,
      ) ||
      configured <=
        0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SHIFT_THRESHOLD_INVALID',

        message:
          'The pricing policy does not contain a valid normal contract shift duration.',
      });
    }

    return configured;
  }

  private contractPaymentDueDays(
    rules:
      Prisma.JsonValue |
      null |
      undefined,
  ) {
    const raw =
      this.objectValue(
        rules,
      );

    const configured =
      Number(
        raw.contractClientPaymentDueDays,
      );

    if (
      Number.isInteger(
        configured,
      ) &&
      configured >=
        0 &&
      configured <=
        30
    ) {
      return configured;
    }

    /*
     * Compatibility for your existing v1 PricingPolicy, which
     * predates this optional field.
     */
    return 0;
  }

  private weekStart(
    instant:
      Date,
  ) {
    const local =
      new Date(
        instant.getTime() +
          UGANDA_OFFSET_MS,
      );

    const year =
      local.getUTCFullYear();

    const month =
      local.getUTCMonth();

    const date =
      local.getUTCDate();

    const weekday =
      local.getUTCDay();

    const daysSinceMonday =
      (
        weekday +
        6
      ) %
      7;

    const localMondayAsUtc =
      Date.UTC(
        year,
        month,
        date -
          daysSinceMonday,
        0,
        0,
        0,
        0,
      );

    return new Date(
      localMondayAsUtc -
        UGANDA_OFFSET_MS,
    );
  }

  private nextUgandaMidnight(
    instant:
      Date,
  ) {
    const local =
      new Date(
        instant.getTime() +
          UGANDA_OFFSET_MS,
      );

    const nextLocalMidnightAsUtc =
      Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        local.getUTCDate() +
          1,
        0,
        0,
        0,
        0,
      );

    return new Date(
      nextLocalMidnightAsUtc -
        UGANDA_OFFSET_MS,
    );
  }

  private ugandaDateKey(
    instant:
      Date,
  ) {
    const local =
      new Date(
        instant.getTime() +
          UGANDA_OFFSET_MS,
      );

    return new Date(
      Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        local.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
    );
  }

  private contractDateKeyToInstant(
    dateKey:
      Date,
  ) {
    return new Date(
      Date.UTC(
        dateKey.getUTCFullYear(),
        dateKey.getUTCMonth(),
        dateKey.getUTCDate(),
        0,
        0,
        0,
        0,
      ) -
        UGANDA_OFFSET_MS,
    );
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
