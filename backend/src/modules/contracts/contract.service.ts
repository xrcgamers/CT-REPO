import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  CaretakerStatus,
  ContractDuration,
  ContractFailureReason,
  ContractFrequency,
  ContractSessionStatus,
  ContractStatus,
  DayOfWeek,
  PriceCalculationType,
  PricingPolicyStatus,
  Prisma,
  Role,
  SessionStatus,
  UserStatus,
} from '@prisma/client';
import {
  randomBytes,
} from 'crypto';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  CancelContractSessionDto,
} from './dto/cancel-contract-session.dto';
import {
  CreateContractDto,
} from './dto/create-contract.dto';
import {
  RequestContractTimeChangeDto,
} from './dto/request-contract-time-change.dto';
import {
  RequestReliefDto,
} from './dto/request-relief.dto';
import {
  CONTRACT_SESSION_ROLLING_DAYS,
  CONTRACT_TERMS_VERSION,
  UGANDA_UTC_OFFSET_HOURS,
} from './contract.constants';

const DAY_INDEX:
  Record<
    DayOfWeek,
    number
  > = {
    [DayOfWeek.SUNDAY]: 0,
    [DayOfWeek.MONDAY]: 1,
    [DayOfWeek.TUESDAY]: 2,
    [DayOfWeek.WEDNESDAY]: 3,
    [DayOfWeek.THURSDAY]: 4,
    [DayOfWeek.FRIDAY]: 5,
    [DayOfWeek.SATURDAY]: 6,
  };

@Injectable()
export class ContractService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async createContract(
    userId: string,
    role: Role,
    dto: CreateContractDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only clients can create contracts',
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
          status: true,
          phone: true,
          phoneVerified: true,
          clientProfile: {
            select: {
              id: true,
            },
          },
        },
      });

    if (
      !client ||
      client.status !==
        UserStatus.ACTIVE ||
      !client.clientProfile
    ) {
      throw new BadRequestException(
        'An active client profile is required',
      );
    }

    if (
      !client.phone ||
      !client.phoneVerified
    ) {
      throw new BadRequestException(
        'Verify your phone number before creating a contract',
      );
    }

    const expectedDays =
      dto.frequency ===
      ContractFrequency.THREE_DAYS_WEEK
        ? 3
        : 5;

    if (
      dto.scheduleDays.length !==
      expectedDays
    ) {
      throw new BadRequestException(
        `${dto.frequency} requires exactly ${expectedDays} recurring weekdays`,
      );
    }

    const startDate =
      this.startOfUgandaDate(
        new Date(
          dto.startDate,
        ),
      );

    if (
      Number.isNaN(
        startDate.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid contract start date',
      );
    }

    const durationMonths =
      this.durationMonths(
        dto.duration,
      );

    const endExclusive =
      this.addMonthsClamped(
        startDate,
        durationMonths,
      );

    const endDate =
      new Date(
        endExclusive.getTime() -
          1,
      );

    const location =
      await this.prisma.serviceLocation.findFirst({
        where: {
          id:
            dto.serviceLocationId,
          ownerId:
            userId,
        },
        select: {
          id: true,
        },
      });

    if (!location) {
      throw new NotFoundException(
        'Service location not found',
      );
    }

    let primaryCaretakerId:
      string | undefined;

    if (
      dto.primaryCaretakerId
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findFirst({
          where: {
            id:
              dto.primaryCaretakerId,
            operationalStatus:
              CaretakerStatus.ACTIVE,
            user: {
              status:
                UserStatus.ACTIVE,
              deletedAt:
                null,
            },
            services: {
              some: {
                serviceType:
                  dto.serviceType,
                active:
                  true,
              },
            },
          },
          select: {
            id: true,
          },
        });

      if (!caretaker) {
        throw new BadRequestException(
          'Selected caretaker is not eligible for this service',
        );
      }

      const workedTogether =
        await this.prisma.session.findFirst({
          where: {
            clientId:
              userId,
            caretakerId:
              caretaker.id,
            status: {
              in: [
                SessionStatus.COMPLETED,
                SessionStatus.COMPLETED_AUTO,
              ],
            },
          },
          select: {
            id: true,
          },
        });

      if (!workedTogether) {
        throw new BadRequestException(
          'A primary contract caretaker must be someone you have previously completed a session with',
        );
      }

      primaryCaretakerId =
        caretaker.id;
    }

    const policy =
      await this.getActivePricingPolicy();

    if (
      dto.dailyDurationMinutes <
      policy.contractMinimumDailyMinutes
    ) {
      throw new BadRequestException(
        `Contract care requires at least ${policy.contractMinimumDailyMinutes} minutes per service day`,
      );
    }

    const serviceDates =
      this.calculateServiceDates(
        startDate,
        endExclusive,
        dto.scheduleDays.map(
          (day) =>
            day.dayOfWeek,
        ),
      );

    if (
      serviceDates.length ===
      0
    ) {
      throw new BadRequestException(
        'Contract schedule does not produce any service dates',
      );
    }

    const weeklyRate =
      dto.frequency ===
      ContractFrequency.THREE_DAYS_WEEK
        ? policy.threeDayWeeklyRate
        : policy.fiveDayWeeklyRate;

    const totalPrice =
      Math.round(
        (
          weeklyRate *
          serviceDates.length
        ) /
          expectedDays,
      );

    const publicCode =
      this.generateCode(
        'CT',
      );

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const snapshot =
            await tx.pricingSnapshot.create({
              data: {
                pricingPolicyId:
                  policy.id,
                calculationType:
                  PriceCalculationType.CONTRACT,
                currency:
                  policy.currency,
                baseAmount:
                  totalPrice,
                adjustmentsAmount:
                  0,
                finalAmount:
                  totalPrice,
                durationMinutes:
                  dto.dailyDurationMinutes,
                calculationDetails: {
                  policyVersion:
                    policy.version,
                  weeklyRate,
                  frequency:
                    dto.frequency,
                  recurringDays:
                    dto.scheduleDays.map(
                      (day) =>
                        day.dayOfWeek,
                    ),
                  serviceDateCount:
                    serviceDates.length,
                  pricingMethod:
                    'WEEKLY_RATE_PRORATED_BY_ACTUAL_SERVICE_DATES',
                },
              },
            });

          const contract =
            await tx.contract.create({
              data: {
                publicCode,
                clientId:
                  userId,
                serviceType:
                  dto.serviceType,
                primaryCaretakerId,
                duration:
                  dto.duration,
                frequency:
                  dto.frequency,
                startDate,
                endDate,
                dailyDurationMinutes:
                  dto.dailyDurationMinutes,
                serviceLocationId:
                  dto.serviceLocationId,
                specialInstructions:
                  dto.specialInstructions?.trim(),
                status:
                  ContractStatus.DRAFT,
                pricingSnapshotId:
                  snapshot.id,
                termsVersion:
                  CONTRACT_TERMS_VERSION,
                createdById:
                  userId,
                scheduleDays: {
                  create:
                    dto.scheduleDays.map(
                      (day) => ({
                        dayOfWeek:
                          day.dayOfWeek,
                        startTime:
                          day.startTime,
                        durationMinutes:
                          dto.dailyDurationMinutes,
                        active:
                          true,
                      }),
                    ),
                },
              },
              include: {
                scheduleDays:
                  true,
                pricingSnapshot:
                  true,
                primaryCaretaker: {
                  select: {
                    id: true,
                    publicCode: true,
                    user: {
                      select: {
                        firstName: true,
                        lastName: true,
                        profilePhoto: true,
                      },
                    },
                  },
                },
              },
            });

          return contract;
        },
      );

    return {
      success: true,
      message:
        'Contract draft created. Review and accept the terms to continue.',
      data:
        result,
    };
  }

  async clientAcceptContract(
    userId: string,
    role: Role,
    contractId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can accept contract terms',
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
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      contract.status !==
        ContractStatus.DRAFT &&
      contract.status !==
        ContractStatus.PENDING_CLIENT_ACCEPTANCE
    ) {
      throw new BadRequestException(
        `Contract cannot be accepted from ${contract.status}`,
      );
    }

    const now =
      new Date();

    const updated =
      await this.prisma.contract.update({
        where: {
          id:
            contract.id,
        },
        data: {
          clientAcceptedAt:
            now,
          clientAcceptedIp:
            ipAddress,
          clientAcceptedDevice:
            userAgent?.slice(
              0,
              1000,
            ),
          status:
            ContractStatus.PENDING_CT_CONFIRMATION,
        },
      });

    return {
      success: true,
      message:
        contract.primaryCaretakerId
          ? 'Contract accepted. Waiting for caretaker confirmation.'
          : 'Contract accepted. Waiting for Caretake to match a primary caretaker.',
      data:
        updated,
    };
  }

  async caretakerAcceptContract(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the selected caretaker can confirm this contract',
      );
    }

    const caretaker =
      await this.getCaretaker(
        userId,
      );

    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        include: {
          scheduleDays:
            true,
          pricingSnapshot:
            true,
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      contract.primaryCaretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException(
        'You are not the selected primary caretaker for this contract',
      );
    }

    if (
      contract.status !==
      ContractStatus.PENDING_CT_CONFIRMATION
    ) {
      throw new BadRequestException(
        `Contract cannot be confirmed from ${contract.status}`,
      );
    }

    if (
      !contract.clientAcceptedAt
    ) {
      throw new BadRequestException(
        'The client must accept the contract before caretaker confirmation',
      );
    }

    await this.assertCaretakerScheduleAvailable(
      caretaker.id,
      contract.scheduleDays,
      contract.startDate,
      contract.endDate,
    );

    const now =
      new Date();

    await this.prisma.contract.update({
      where: {
        id:
          contract.id,
      },
      data: {
        caretakerAcceptedAt:
          now,
        activatedAt:
          now,
        status:
          ContractStatus.ACTIVE,
      },
    });

    await this.createBillingPeriods(
      contract.id,
    );

    await this.generateRollingSessions(
      contract.id,
    );

    return this.getContract(
      userId,
      role,
      contract.id,
    );
  }

  async listMyContracts(
    userId: string,
    role: Role,
  ) {
    let where:
      Prisma.ContractWhereInput;

    if (
      role === Role.CLIENT
    ) {
      where = {
        clientId:
          userId,
      };
    } else if (
      role ===
      Role.CARETAKER
    ) {
      const caretaker =
        await this.getCaretaker(
          userId,
        );

      where = {
        primaryCaretakerId:
          caretaker.id,
      };
    } else {
      throw new ForbiddenException();
    }

    const rows =
      await this.prisma.contract.findMany({
        where,
        include: {
          pricingSnapshot:
            true,
          scheduleDays:
            true,
          primaryCaretaker: {
            select: {
              id: true,
              publicCode: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
          sessions: {
            where: {
              serviceDate: {
                gte:
                  new Date(),
              },
            },
            orderBy: {
              serviceDate:
                'asc',
            },
            take: 10,
          },
        },
        orderBy: {
          createdAt:
            'desc',
        },
      });

    return {
      success: true,
      data: rows,
    };
  }

  async getContract(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    await this.assertContractAccess(
      userId,
      role,
      contractId,
    );

    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        include: {
          pricingSnapshot:
            true,
          scheduleDays: {
            orderBy: {
              dayOfWeek:
                'asc',
            },
          },
          primaryCaretaker: {
            select: {
              id: true,
              publicCode: true,
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  profilePhoto: true,
                },
              },
            },
          },
          serviceLocation:
            true,
          sessions: {
            orderBy: {
              serviceDate:
                'asc',
            },
          },
          billingPeriods: {
            orderBy: {
              periodNumber:
                'asc',
            },
          },
          amendments: {
            orderBy: {
              createdAt:
                'desc',
            },
          },
        },
      });

    return {
      success: true,
      data:
        contract,
    };
  }

  async generateRollingSessionsForParticipant(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    await this.assertContractAccess(
      userId,
      role,
      contractId,
    );

    const result =
      await this.generateRollingSessions(
        contractId,
      );

    return {
      success: true,
      data:
        result,
    };
  }

  async confirmComing(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId:
      string,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can confirm a contract service date',
      );
    }

    const row =
      await this.getClientContractSession(
        userId,
        contractId,
        contractSessionId,
      );

    if (
      row.status ===
      ContractSessionStatus.CANCELLED_BY_CLIENT ||
      row.status ===
      ContractSessionStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `Session cannot be confirmed from ${row.status}`,
      );
    }

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          clientConfirmedComingAt:
            new Date(),
          status:
            ContractSessionStatus.CLIENT_CONFIRMED,
        },
      });

    return {
      success: true,
      message:
        'Attendance confirmed for this date',
      data:
        updated,
    };
  }

  async cancelContractSession(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId:
      string,
    dto: CancelContractSessionDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can cancel a contract service date',
      );
    }

    const row =
      await this.getClientContractSession(
        userId,
        contractId,
        contractSessionId,
      );

    if (
      row.status ===
        ContractSessionStatus.COMPLETED ||
      row.status ===
        ContractSessionStatus.CANCELLED_BY_CLIENT
    ) {
      throw new BadRequestException(
        `Session cannot be cancelled from ${row.status}`,
      );
    }

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          status:
            ContractSessionStatus.CANCELLED_BY_CLIENT,
          clientCancelledAt:
            new Date(),
          clientCancellationReason:
            dto.reason.trim(),
          failureReason:
            ContractFailureReason.CLIENT_CANCELLED,
        },
      });

    return {
      success: true,
      message:
        'This calendar date was cancelled. The fixed contract price is unchanged.',
      data:
        updated,
    };
  }

  async requestTimeChange(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId:
      string,
    dto: RequestContractTimeChangeDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can request a time change',
      );
    }

    const row =
      await this.getClientContractSession(
        userId,
        contractId,
        contractSessionId,
      );

    const requestedStartAt =
      new Date(
        dto.requestedStartAt,
      );

    if (
      Number.isNaN(
        requestedStartAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid requested time',
      );
    }

    if (
      !this.sameUgandaCalendarDate(
        row.serviceDate,
        requestedStartAt,
      )
    ) {
      throw new BadRequestException(
        'A per-date time change must stay on the same service date',
      );
    }

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          timeChangeRequestedAt:
            new Date(),
          requestedStartAt,
          status:
            ContractSessionStatus.TIME_CHANGE_REQUESTED,
        },
      });

    return {
      success: true,
      message:
        'Time change requested. Waiting for caretaker acceptance.',
      data:
        updated,
    };
  }

  async acceptTimeChange(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId:
      string,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the assigned caretaker can accept a time change',
      );
    }

    const caretaker =
      await this.getCaretaker(
        userId,
      );

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,
          contractId,
          assignedCaretakerId:
            caretaker.id,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract session not found',
      );
    }

    if (
      row.status !==
        ContractSessionStatus.TIME_CHANGE_REQUESTED ||
      !row.requestedStartAt
    ) {
      throw new BadRequestException(
        'There is no pending time change request',
      );
    }

    const durationMs =
      row.scheduledEndAt.getTime() -
      row.scheduledStartAt.getTime();

    const newEnd =
      new Date(
        row.requestedStartAt.getTime() +
          durationMs,
      );

    await this.assertNoCaretakerConflict(
      caretaker.id,
      row.requestedStartAt,
      newEnd,
      row.id,
    );

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          scheduledStartAt:
            row.requestedStartAt,
          scheduledEndAt:
            newEnd,
          timeChangeAcceptedAt:
            new Date(),
          status:
            ContractSessionStatus.CONFIRMED,
        },
      });

    return {
      success: true,
      message:
        'Time change accepted',
      data:
        updated,
    };
  }

  async requestRelief(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId:
      string,
    dto: RequestReliefDto,
  ) {
    await this.assertContractAccess(
      userId,
      role,
      contractId,
    );

    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,
          contractId,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract session not found',
      );
    }

    if (
      row.status ===
        ContractSessionStatus.COMPLETED ||
      row.status ===
        ContractSessionStatus.CANCELLED_BY_CLIENT
    ) {
      throw new BadRequestException(
        `Relief cannot be requested from ${row.status}`,
      );
    }

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          reliefRequestedAt:
            new Date(),
          status:
            ContractSessionStatus.RELIEF_REQUESTED,
        },
      });

    return {
      success: true,
      message:
        'Relief caretaker requested. Caretake matching is required.',
      data: {
        ...updated,
        requestReason:
          dto.reason?.trim() ??
          null,
      },
    };
  }

  async generateRollingSessions(
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        include: {
          scheduleDays: {
            where: {
              active:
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

    if (
      contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Only active contracts generate service dates',
      );
    }

    const nowUganda =
      this.startOfUgandaDate(
        new Date(),
      );

    const generationStart =
      nowUganda >
      contract.startDate
        ? nowUganda
        : contract.startDate;

    const contractEndExclusive =
      new Date(
        contract.endDate.getTime() +
          1,
      );

    const rollingEnd =
      new Date(
        generationStart.getTime() +
          CONTRACT_SESSION_ROLLING_DAYS *
            24 *
            60 *
            60 *
            1000,
      );

    const generationEnd =
      rollingEnd <
      contractEndExclusive
        ? rollingEnd
        : contractEndExclusive;

    let created =
      0;
    let existing =
      0;

    for (
      const scheduleDay of
        contract.scheduleDays
    ) {
      const dates =
        this.calculateServiceDates(
          generationStart,
          generationEnd,
          [
            scheduleDay.dayOfWeek,
          ],
        );

      for (
        const serviceDate of
          dates
      ) {
        const found =
          await this.prisma.contractSession.findFirst({
            where: {
              contractId:
                contract.id,
              serviceDate,
            },
            select: {
              id: true,
            },
          });

        if (found) {
          existing += 1;
          continue;
        }

        const scheduledStartAt =
          this.atUgandaLocalTime(
            serviceDate,
            scheduleDay.startTime,
          );

        const scheduledEndAt =
          new Date(
            scheduledStartAt.getTime() +
              scheduleDay.durationMinutes *
                60 *
                1000,
          );

        await this.prisma.contractSession.create({
          data: {
            contractId:
              contract.id,
            scheduleDayId:
              scheduleDay.id,
            serviceDate,
            scheduledStartAt,
            scheduledEndAt,
            assignedCaretakerId:
              contract.primaryCaretakerId,
            isReliefCaretaker:
              false,
            status:
              ContractSessionStatus.SCHEDULED,
          },
        });

        created += 1;
      }
    }

    return {
      contractId,
      created,
      existing,
      generationStart,
      generationEnd,
    };
  }

  private async createBillingPeriods(
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        include: {
          scheduleDays: {
            where: {
              active:
                true,
            },
          },
          pricingSnapshot:
            true,
        },
      });

    if (
      !contract ||
      !contract.pricingSnapshot
    ) {
      throw new NotFoundException(
        'Contract pricing was not found',
      );
    }

    const months =
      this.durationMonths(
        contract.duration,
      );

    const totalAmount =
      contract.pricingSnapshot
        .finalAmount;

    let allocated =
      0;

    for (
      let i = 0;
      i < months;
      i += 1
    ) {
      const periodStart =
        this.addMonthsClamped(
          contract.startDate,
          i,
        );

      const periodEndExclusive =
        this.addMonthsClamped(
          contract.startDate,
          i + 1,
        );

      const days =
        this.calculateServiceDates(
          periodStart,
          periodEndExclusive,
          contract.scheduleDays.map(
            (row) =>
              row.dayOfWeek,
          ),
        ).length;

      const allDays =
        this.calculateServiceDates(
          contract.startDate,
          new Date(
            contract.endDate.getTime() +
              1,
          ),
          contract.scheduleDays.map(
            (row) =>
              row.dayOfWeek,
          ),
        ).length;

      const isLast =
        i ===
        months - 1;

      const baseAmount =
        isLast
          ? totalAmount -
            allocated
          : Math.round(
              totalAmount *
                (
                  days /
                  Math.max(
                    1,
                    allDays,
                  )
                ),
            );

      allocated +=
        baseAmount;

      await this.prisma.contractBillingPeriod.upsert({
        where: {
          contractId_periodNumber: {
            contractId:
              contract.id,
            periodNumber:
              i + 1,
          },
        },
        create: {
          contractId:
            contract.id,
          periodNumber:
            i + 1,
          periodStart,
          periodEnd:
            new Date(
              periodEndExclusive.getTime() -
                1,
            ),
          baseAmount,
          creditAmount:
            0,
          amountDue:
            baseAmount,
          amountConfirmedReceived:
            0,
          outstandingAmount:
            baseAmount,
          dueAt:
            periodStart,
        },
        update: {},
      });
    }
  }

  private async getActivePricingPolicy() {
    const now =
      new Date();

    const policy =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,
          AND: [
            {
              OR: [
                {
                  effectiveFrom:
                    null,
                },
                {
                  effectiveFrom: {
                    lte:
                      now,
                  },
                },
              ],
            },
            {
              OR: [
                {
                  effectiveUntil:
                    null,
                },
                {
                  effectiveUntil: {
                    gt:
                      now,
                  },
                },
              ],
            },
          ],
        },
        orderBy: {
          version:
            'desc',
        },
      });

    if (!policy) {
      throw new BadRequestException(
        'No active pricing policy is configured',
      );
    }

    return policy;
  }

  private async assertContractAccess(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },
        select: {
          id: true,
          clientId: true,
          primaryCaretakerId:
            true,
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      role === Role.CLIENT
    ) {
      if (
        contract.clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'You do not have access to this contract',
        );
      }

      return;
    }

    if (
      role ===
      Role.CARETAKER
    ) {
      const caretaker =
        await this.getCaretaker(
          userId,
        );

      if (
        contract.primaryCaretakerId !==
        caretaker.id
      ) {
        throw new ForbiddenException(
          'You do not have access to this contract',
        );
      }

      return;
    }

    throw new ForbiddenException();
  }

  private async getClientContractSession(
    userId: string,
    contractId: string,
    contractSessionId:
      string,
  ) {
    const row =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            contractSessionId,
          contractId,
          contract: {
            clientId:
              userId,
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract session not found',
      );
    }

    return row;
  }

  private async getCaretaker(
    userId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          id: true,
          availabilityStatus:
            true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return caretaker;
  }

  private async assertCaretakerScheduleAvailable(
    caretakerId: string,
    scheduleDays: Array<{
      dayOfWeek: DayOfWeek;
      startTime: string;
      durationMinutes: number;
    }>,
    startDate: Date,
    endDate: Date,
  ) {
    const ruleCount =
      await this.prisma.availabilityRule.count({
        where: {
          caretakerId,
          active:
            true,
          dayOfWeek: {
            in:
              scheduleDays.map(
                (row) =>
                  row.dayOfWeek,
              ),
          },
        },
      });

    if (
      ruleCount <
      scheduleDays.length
    ) {
      throw new BadRequestException(
        'Caretaker availability does not cover all selected contract weekdays',
      );
    }

    const conflict =
      await this.prisma.contractSession.findFirst({
        where: {
          assignedCaretakerId:
            caretakerId,
          status: {
            notIn: [
              ContractSessionStatus.CANCELLED_BY_CLIENT,
              ContractSessionStatus.SERVICE_FAILURE,
              ContractSessionStatus.COMPLETED,
            ],
          },
          serviceDate: {
            gte:
              startDate,
            lte:
              endDate,
          },
        },
        select: {
          id: true,
        },
      });

    if (conflict) {
      /*
       * Existing generated contract dates are a strong conflict signal.
       * Exact time-overlap checks still run on per-date time changes.
       */
      throw new BadRequestException(
        'Caretaker already has contract service dates in the requested period',
      );
    }
  }

  private async assertNoCaretakerConflict(
    caretakerId: string,
    startAt: Date,
    endAt: Date,
    excludeContractSessionId:
      string,
  ) {
    const contractConflict =
      await this.prisma.contractSession.findFirst({
        where: {
          id: {
            not:
              excludeContractSessionId,
          },
          assignedCaretakerId:
            caretakerId,
          status: {
            notIn: [
              ContractSessionStatus.CANCELLED_BY_CLIENT,
              ContractSessionStatus.SERVICE_FAILURE,
              ContractSessionStatus.COMPLETED,
            ],
          },
          scheduledStartAt: {
            lt:
              endAt,
          },
          scheduledEndAt: {
            gt:
              startAt,
          },
        },
        select: {
          id: true,
        },
      });

    if (contractConflict) {
      throw new BadRequestException(
        'Requested time conflicts with another contract session',
      );
    }

    const bookingConflict =
      await this.prisma.caretakerAssignment.findFirst({
        where: {
          caretakerId,
          status:
            AssignmentStatus.ACTIVE,
          scheduledStartAt: {
            lt:
              endAt,
          },
          scheduledEndAt: {
            gt:
              startAt,
          },
        },
        select: {
          id: true,
        },
      });

    if (bookingConflict) {
      throw new BadRequestException(
        'Requested time conflicts with another booking assignment',
      );
    }
  }

  private durationMonths(
    duration:
      ContractDuration,
  ) {
    switch (
      duration
    ) {
      case ContractDuration.ONE_MONTH:
        return 1;
      case ContractDuration.TWO_MONTHS:
        return 2;
      case ContractDuration.THREE_MONTHS:
        return 3;
      default:
        throw new BadRequestException(
          'Unsupported contract duration',
        );
    }
  }

  private calculateServiceDates(
    startInclusive: Date,
    endExclusive: Date,
    days:
      DayOfWeek[],
  ) {
    const wanted =
      new Set(
        days.map(
          (day) =>
            DAY_INDEX[
              day
            ],
        ),
      );

    const dates:
      Date[] =
      [];

    let cursor =
      this.startOfUgandaDate(
        startInclusive,
      );

    const end =
      this.startOfUgandaDate(
        endExclusive,
      );

    while (
      cursor <
      end
    ) {
      const localWeekday =
        this.ugandaWeekday(
          cursor,
        );

      if (
        wanted.has(
          localWeekday,
        )
      ) {
        dates.push(
          new Date(
            cursor,
          ),
        );
      }

      cursor =
        new Date(
          cursor.getTime() +
            24 *
              60 *
              60 *
              1000,
        );
    }

    return dates;
  }

  private startOfUgandaDate(
    value: Date,
  ) {
    const shifted =
      new Date(
        value.getTime() +
          UGANDA_UTC_OFFSET_HOURS *
            60 *
            60 *
            1000,
      );

    return new Date(
      Date.UTC(
        shifted.getUTCFullYear(),
        shifted.getUTCMonth(),
        shifted.getUTCDate(),
      ) -
        UGANDA_UTC_OFFSET_HOURS *
          60 *
          60 *
          1000,
    );
  }

  private ugandaWeekday(
    value: Date,
  ) {
    const shifted =
      new Date(
        value.getTime() +
          UGANDA_UTC_OFFSET_HOURS *
            60 *
            60 *
            1000,
      );

    return shifted.getUTCDay();
  }

  private atUgandaLocalTime(
    serviceDate: Date,
    time:
      string,
  ) {
    const shifted =
      new Date(
        serviceDate.getTime() +
          UGANDA_UTC_OFFSET_HOURS *
            60 *
            60 *
            1000,
      );

    const [
      hour,
      minute,
    ] =
      time
        .split(':')
        .map(
          Number,
        );

    return new Date(
      Date.UTC(
        shifted.getUTCFullYear(),
        shifted.getUTCMonth(),
        shifted.getUTCDate(),
        hour,
        minute,
      ) -
        UGANDA_UTC_OFFSET_HOURS *
          60 *
          60 *
          1000,
    );
  }

  private sameUgandaCalendarDate(
    a: Date,
    b: Date,
  ) {
    return (
      this.startOfUgandaDate(
        a,
      ).getTime() ===
      this.startOfUgandaDate(
        b,
      ).getTime()
    );
  }

  private addMonthsClamped(
    value: Date,
    months: number,
  ) {
    const shifted =
      new Date(
        value.getTime() +
          UGANDA_UTC_OFFSET_HOURS *
            60 *
            60 *
            1000,
      );

    const year =
      shifted.getUTCFullYear();
    const month =
      shifted.getUTCMonth();
    const day =
      shifted.getUTCDate();

    const targetMonthDate =
      new Date(
        Date.UTC(
          year,
          month +
            months,
          1,
        ),
      );

    const lastDay =
      new Date(
        Date.UTC(
          targetMonthDate.getUTCFullYear(),
          targetMonthDate.getUTCMonth() +
            1,
          0,
        ),
      ).getUTCDate();

    const clampedDay =
      Math.min(
        day,
        lastDay,
      );

    return new Date(
      Date.UTC(
        targetMonthDate.getUTCFullYear(),
        targetMonthDate.getUTCMonth(),
        clampedDay,
      ) -
        UGANDA_UTC_OFFSET_HOURS *
          60 *
          60 *
          1000,
    );
  }

  private generateCode(
    prefix: string,
  ) {
    return `${prefix}-${randomBytes(
      4,
    )
      .toString(
        'hex',
      )
      .toUpperCase()}`;
  }
}
