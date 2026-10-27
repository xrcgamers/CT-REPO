// CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
// CARETAKE_CONTRACT_SERVICETYPE_IMPORT_FIX_V1
﻿import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  ContractAmendmentStatus,
  ContractAmendmentType,
  ContractDuration,
  ContractFailureReason,
  ContractFrequency,
  ContractSessionStatus,
  ContractStatus,
  DayOfWeek,
  PriceCalculationType,
  PricingPolicyStatus,
  Prisma,

  CaretakerStatus,
  UserStatus,
  ServiceType,
} from '@prisma/client';
import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';

import { ActivityPolicyService } from '../activities/activity-policy.service';
import {
  parseContractPricingRules,
} from '../pricing/pricing.service';

import {
  CONTRACT_SESSION_ROLLING_DAYS,
} from './contract.constants';

import {
  contractSessionClientControls,
} from './contract-session-policy';

import {
  ContractAutomationQueueService,
} from './contract-automation.queue.service';

import { CreateContractRequestDto } from './dto/create-contract-request.dto';
import { RequestContractAmendmentDto } from './dto/request-contract-amendment.dto';
import { ReviewContractDto } from './dto/review-contract.dto';
import { UpdateContractRequestDto } from './dto/update-contract-request.dto';

const DAY_INDEX: Record<DayOfWeek, number> = {
  [DayOfWeek.SUNDAY]: 0,
  [DayOfWeek.MONDAY]: 1,
  [DayOfWeek.TUESDAY]: 2,
  [DayOfWeek.WEDNESDAY]: 3,
  [DayOfWeek.THURSDAY]: 4,
  [DayOfWeek.FRIDAY]: 5,
  [DayOfWeek.SATURDAY]: 6,
};

/*
 * MVP1 contract schedules are Uganda-local wall-clock schedules.
 *
 * PostgreSQL DateTime values remain UTC instants.
 *
 * Example:
 *
 * Contract schedule: 08:00 Uganda
 * Stored instant:    05:00 UTC
 *
 * serviceDate remains a UTC-midnight DATE KEY representing
 * the corresponding Uganda calendar date.
 */
const UGANDA_UTC_OFFSET_HOURS = 3;

const UGANDA_UTC_OFFSET_MS =
  UGANDA_UTC_OFFSET_HOURS *
  60 *
  60 *
  1000;

type ContractScheduleInput = {
  dayOfWeek: DayOfWeek;
  startTime: string;
  durationMinutes: number;
  active?: boolean;
};

@Injectable()
export class ContractService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityPolicy: ActivityPolicyService,
    private readonly contractAutomationQueue:
  ContractAutomationQueueService,
  ) {}

  // ===========================================================================
  // CLIENT CONTRACT REQUEST
  // ===========================================================================

  async createClientRequest(
    clientId: string,
    dto: CreateContractRequestDto,
  ) {
    if (
      dto.serviceType !== ServiceType.HOME_CARE &&
      !dto.recipientName?.trim()
    ) {
      throw new BadRequestException({
        code: 'CONTRACT_RECIPIENT_REQUIRED',
        message: 'Choose who will receive care before continuing.',
      });
    }

    const requiredDays =
      dto.frequency === ContractFrequency.THREE_DAYS_WEEK
        ? 3
        : 5;

    if (dto.scheduleDays.length !== requiredDays) {
      throw new BadRequestException({
        code: 'CONTRACT_DAY_COUNT_INVALID',
        message: `Choose exactly ${requiredDays} care days for this contract.`,
      });
    }

    const uniqueDays = new Set(
      dto.scheduleDays.map(
        (value) => value.dayOfWeek,
      ),
    );

    if (uniqueDays.size !== requiredDays) {
      throw new BadRequestException({
        code: 'CONTRACT_DAYS_DUPLICATED',
        message:
          'Choose each care day only once.',
      });
    }

    const startDate =
      this.dateOnly(
        dto.startDate,
      );

    const endDate =
      this.dateOnly(
        dto.endDate,
      );

    if (endDate <= startDate) {
      throw new BadRequestException({
        code: 'CONTRACT_DATE_RANGE_INVALID',
        message:
          'Choose an end date after the contract start date.',
      });
    }

    const duration =
      this.contractDuration(
        startDate,
        endDate,
      );

    const location =
      await this.prisma.serviceLocation.findFirst({
        where: {
          id:
            dto.serviceLocationId,
          ownerId:
            clientId,
        },
        select: {
          id: true,
        },
      });

    if (!location) {
      throw new BadRequestException({
        code: 'LOCATION_NOT_AVAILABLE',
        message:
          'This care location is not available for your account. Please confirm the location again.',
      });
    }

    if (dto.preferredCaretakerId) {
      const preferred =
        await this.prisma.clientFavouriteCaretaker.findFirst({
          where: {
            clientId,

            caretakerId:
              dto.preferredCaretakerId,

            caretaker: {
              operationalStatus:
                CaretakerStatus.ACTIVE,

              user: {
                status:
                  UserStatus.ACTIVE,
                deletedAt: null,
              },

              services: {
                some: {
                  serviceType:
                    dto.serviceType,
                  active: true,
                },
              },
            },
          },

          select: {
            caretakerId: true,
          },
        });

      if (!preferred) {
        throw new BadRequestException({
          code:
            'PREFERRED_CARETAKER_NOT_AVAILABLE',

          message:
            'This preferred caretaker is not currently available for this service. You can continue without a specific caretaker preference.',
        });
      }
    }

    const requestedActivities = [
      ...new Set(
        dto.activityNames
          .map(
            (value) =>
              value.trim(),
          )
          .filter(Boolean),
      ),
    ];

    const activities =
      await this.activityPolicy.validateBookingActivities(
        dto.serviceType,
        requestedActivities,
      );

    if (!activities.length) {
      throw new BadRequestException({
        code: 'ACTIVITIES_REQUIRED',
        message:
          'Please select at least one care activity before continuing.',
      });
    }

    const pricingPolicy =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,
        },
        orderBy: {
          version: 'desc',
        },
      });

    if (!pricingPolicy) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_NOT_AVAILABLE',
        message:
          'Contract pricing is temporarily unavailable. Please try again later.',
      });
    }

    // -------------------------------------------------------------------------
    // Admin-controlled contract offerings
    // -------------------------------------------------------------------------

    const contractPricingRules =
      parseContractPricingRules(
        pricingPolicy.contractPricingRules,
      );

    if (
      !contractPricingRules.durations[
        duration
      ]
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OPTION_NOT_AVAILABLE',
        message:
          'The selected contract duration is not currently available.',
      });
    }

    if (
      !contractPricingRules.frequencies[
        dto.frequency
      ]
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OPTION_NOT_AVAILABLE',
        message:
          'The selected contract frequency is not currently available.',
      });
    }

    // -------------------------------------------------------------------------
    // Validate recurring care windows
    // -------------------------------------------------------------------------

    const normalizedDays:
      ContractScheduleInput[] =
        dto.scheduleDays.map(
          (day) => {
            const durationMinutes =
              this.careWindowDurationMinutes(
                day.startTime,
                day.endTime,
              );

            if (
              durationMinutes >
              9 * 60
            ) {
              throw new BadRequestException({
                code:
                  'DURATION_OUT_OF_RANGE',
                message:
                  'Each continuous contract shift can be no longer than 9 hours in MVP1.',
              });
            }

            if (
              durationMinutes <
              pricingPolicy.contractMinimumDailyMinutes
            ) {
              throw new BadRequestException({
                code:
                  'CONTRACT_DAILY_DURATION_TOO_SHORT',
                message:
                  `Contract care requires at least ${pricingPolicy.contractMinimumDailyMinutes} minutes per service day.`,
              });
            }

            return {
              dayOfWeek:
                day.dayOfWeek,
              startTime:
                day.startTime,
              durationMinutes,
              active: true,
            };
          },
        );

    // -------------------------------------------------------------------------
    // Weekly rate
    // -------------------------------------------------------------------------

    const weeklyRate =
      dto.frequency ===
      ContractFrequency.THREE_DAYS_WEEK
        ? pricingPolicy.threeDayWeeklyRate
        : pricingPolicy.fiveDayWeeklyRate;

    if (
      !weeklyRate ||
      weeklyRate <= 0
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_NOT_AVAILABLE',
        message:
          'Contract pricing is not configured for this weekly schedule yet.',
      });
    }

    // -------------------------------------------------------------------------
    // Calculate fixed contract price from actual service occurrences
    // -------------------------------------------------------------------------

    const projectedSessions =
      this.expandSessions(
        startDate,
        endDate,
        normalizedDays.map(
          (day, index) => ({
            id:
              `projection-${index}`,
            dayOfWeek:
              day.dayOfWeek,
            startTime:
              day.startTime,
            durationMinutes:
              day.durationMinutes,
          }),
        ),
      );

    if (
      !projectedSessions.length
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_SCHEDULE_EMPTY',
        message:
          'The selected contract schedule does not produce any care dates.',
      });
    }

    const serviceDateCount =
      projectedSessions.length;

    const totalPrice =
      Math.round(
        (
          weeklyRate *
          serviceDateCount
        ) /
          requiredDays,
      );

    const publicCode =
      `CTR-${randomBytes(4)
        .toString('hex')
        .toUpperCase()}`;

    const contract =
      await this.prisma.$transaction(
        async (tx) => {
          const pricingSnapshot =
            await tx.pricingSnapshot.create({
              data: {
                pricingPolicyId:
                  pricingPolicy.id,

                calculationType:
                  PriceCalculationType.CONTRACT,

                currency:
                  pricingPolicy.currency,

                baseAmount:
                  totalPrice,

                finalAmount:
                  totalPrice,

                calculationDetails: {
                  pricingKind:
                    'CONTRACT_FIXED',

                  pricingPolicyVersion:
                    pricingPolicy.version,

                  weeklyRate,

                  frequency:
                    dto.frequency,

                  duration,

                  recurringDays:
                    normalizedDays.map(
                      (day) =>
                        day.dayOfWeek,
                    ),

                  serviceDateCount,

                  expectedDaysPerWeek:
                    requiredDays,

                  pricingMethod:
                    'WEEKLY_RATE_PRORATED_BY_ACTUAL_SERVICE_DATES',

                  scheduleTimezone:
                    'Africa/Kampala',
                } as Prisma.InputJsonValue,
              },
            });

          return tx.contract.create({
            data: {
              publicCode,

              clientId,

              createdById:
                clientId,

              serviceType:
                dto.serviceType,

              duration,

              frequency:
                dto.frequency,

              startDate,

              endDate,

              dailyDurationMinutes:
                Math.max(
                  ...normalizedDays.map(
                    (value) =>
                      value.durationMinutes,
                  ),
                ),

              serviceLocationId:
                dto.serviceLocationId,

              recipientName:
                dto.serviceType === ServiceType.HOME_CARE
                  ? 'Home Care'
                  : dto.recipientName!.trim(),

              activityNames:
                activities.map(
                  (value) =>
                    value.title,
                ),

              carePlanSnapshot:
                dto.carePlanSnapshot
                  ? (dto.carePlanSnapshot as Prisma.InputJsonValue)
                  : undefined,

              sameCaretakerPreferred:
                dto.sameCaretakerPreferred !==
                false,

              preferredCaretakerId:
                dto.preferredCaretakerId ??
                null,

              specialInstructions:
                dto.notes?.trim() ||
                null,

              status:
  ContractStatus.PENDING_STAFF_APPROVAL,

clientAcceptedAt:
  new Date(),

pricingSnapshotId:
  pricingSnapshot.id,

termsVersion:
  'MVP1',

              scheduleDays: {
                create:
                  normalizedDays.map(
                    (day) => ({
                      dayOfWeek:
                        day.dayOfWeek,

                      startTime:
                        day.startTime,

                      durationMinutes:
                        day.durationMinutes,

                      active:
                        true,
                    }),
                  ),
              },
            },

            include: {
              scheduleDays: true,
              pricingSnapshot: true,
            },
          });
        },
      );

    return {
      success: true,
      message:
        'Your contract request was submitted for review.',
      data:
        contract,
    };
  }

  // ===========================================================================
  // CLIENT CONTRACT DETAIL
  // ===========================================================================

  async getClientContract(
    clientId: string,
    contractId: string,
  ) {
    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id:
            contractId,
          clientId,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },

          pricingSnapshot:
            true,

          serviceLocation:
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
            orderBy: {
              scheduledStartAt:
                'asc',
            },

            include: {
              assignedCaretaker: {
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

              proposedReliefCaretaker: {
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

              booking: {
                select: {
                  id: true,
                  publicCode: true,
                  status: true,

                  session: {
                    select: {
                      id: true,
                      status: true,
                      startedAt: true,
                      finishRequestedAt: true,
                      completionConfirmedAt: true,
                      completedAt: true,
                      actualWorkedSeconds: true,
                      overtimeStartedAt: true,
                    },
                  },
                },
              },

              overtimeCharge: {
                select: {
                  id: true,
                  currency: true,

                  requestedMinutes: true,
                  normalPaidMinutes: true,
                  freeThresholdMinutes: true,
                  billableMinutes: true,

                  overtimeHourlyRate: true,

                  amountDue: true,
                  amountPaid: true,

                  status: true,

                  paymentRequiredAt: true,
                  paidAt: true,

                  createdAt: true,
                  updatedAt: true,
                },
              },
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

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',
        message:
          'We could not find this contract.',
      });
    }

    const now =
      new Date();

    return {
      success: true,

      data: {
        ...contract,

        actions: {
          canCancelContract:
  !(
    [
      ContractStatus.CANCELLED,
      ContractStatus.TERMINATED,
      ContractStatus.COMPLETED,
    ] as ContractStatus[]
  ).includes(
    contract.status,
  ),

          canRequestAmendment:
            contract.status ===
              ContractStatus.ACTIVE &&
            !contract.amendments.some(
              (amendment) =>
                amendment.status ===
                ContractAmendmentStatus.PENDING,
            ),
        },

        sessions:
          contract.sessions.map(
            (session) => {
              const terminal =
                session.status ===
                  ContractSessionStatus.CANCELLED_BY_CLIENT ||
                session.status ===
                  ContractSessionStatus.SERVICE_FAILURE ||
                session.status ===
                  ContractSessionStatus.COMPLETED;

              const reliefPending =
                session.status ===
                  ContractSessionStatus.RELIEF_REQUESTED ||
                session.status ===
                  ContractSessionStatus.RELIEF_MATCHING;

              const timeChangePending =
                session.status ===
                ContractSessionStatus.TIME_CHANGE_REQUESTED;

              return {
                ...session,

                ...contractSessionClientControls(
                  session,
                  now,
                ),

                actions: {
                  canRequestTimeChange:
                    contract.status ===
                      ContractStatus.ACTIVE &&
                    !terminal &&
                    !reliefPending &&
                    !session.booking,

                  canApproveRelief:
                    contract.status ===
                      ContractStatus.ACTIVE &&
                    session.status ===
                      ContractSessionStatus.RELIEF_MATCHING &&
                    Boolean(
                      session.proposedReliefCaretakerId,
                    ) &&
                    !session.booking,

                  canOpenCare:
                    contract.status ===
                      ContractStatus.ACTIVE &&
                    !terminal &&
                    Boolean(
                      session.booking?.id,
                    ),

                  timeChangePending,

                  reliefPending,
                },
              };
            },
          ),
      },
    };
  }

  // ===========================================================================
  // EDIT PENDING CONTRACT
  // ===========================================================================

  async editPendingRequest(
    clientId: string,
    contractId: string,
    dto: UpdateContractRequestDto,
  ) {
    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id:
            contractId,
          clientId,
        },

        include: {
          scheduleDays: true,
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',
        message:
          'We could not find this contract request.',
      });
    }

    if (
      contract.status !==
      ContractStatus.PENDING_STAFF_APPROVAL
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_EDIT_REQUIRES_REVIEW',

        message:
          'This active contract cannot be changed directly. Submit a change request for Caretake review.',
      });
    }

    const patch =
      await this.validateContractPatch(
        clientId,
        contract,
        dto,
      );

    const changed =
      await this.prisma.$transaction(
        async (tx) => {
          if (
            patch.scheduleDays
          ) {
            await tx.contractScheduleDay.deleteMany({
              where: {
                contractId,
              },
            });
          }

          return tx.contract.update({
            where: {
              id:
                contractId,
            },

            data: {
              ...patch.contractData,

              approvedById:
                null,

              approvedAt:
                null,

              approvalNotes:
                null,

              ...(patch.scheduleDays
                ? {
                    scheduleDays: {
                      create:
                        patch.scheduleDays,
                    },
                  }
                : {}),
            },

            include: {
              scheduleDays: true,
              pricingSnapshot: true,
            },
          });
        },
      );

    return {
      success: true,

      message:
        'Your contract request was updated and remains waiting for Caretake review.',

      data:
        changed,
    };
  }

  // ===========================================================================
  // AMENDMENTS
  // ===========================================================================

  async requestAmendment(
    clientId: string,
    contractId: string,
    dto: RequestContractAmendmentDto,
  ) {
    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id:
            contractId,
          clientId,
        },

        include: {
          scheduleDays: true,
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',
        message:
          'We could not find this contract.',
      });
    }

    if (
      contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_AMENDMENT_NOT_AVAILABLE',

        message:
          'Changes can only be requested for an active contract.',
      });
    }

    const existing =
      await this.prisma.contractAmendment.findFirst({
        where: {
          contractId,

          status:
            ContractAmendmentStatus.PENDING,
        },
      });

    if (existing) {
      throw new BadRequestException({
        code:
          'CONTRACT_AMENDMENT_ALREADY_PENDING',

        message:
          'A contract change is already waiting for Caretake review.',
      });
    }

    const patch =
      await this.validateContractPatch(
        clientId,
        contract,
        dto,
      );

    const proposedValues = {
      ...patch.contractData,

      ...(patch.contractData.startDate
        ? {
            startDate:
              patch.contractData.startDate.toISOString(),
          }
        : {}),

      ...(patch.contractData.endDate
        ? {
            endDate:
              patch.contractData.endDate.toISOString(),
          }
        : {}),

      scheduleDays:
        patch.scheduleDays ??
        undefined,
    } as Prisma.InputJsonObject;

    const amendment =
      await this.prisma.contractAmendment.create({
        data: {
          contractId,

          requestedById:
            clientId,

          type:
            this.amendmentType(
              dto,
            ),

          previousValues:
            this.contractValues(
              contract,
            ) as Prisma.InputJsonObject,

          proposedValues,

          reason:
            dto.reason.trim(),
        },
      });

    return {
      success: true,

      message:
        'Your contract change was submitted for Caretake review.',

      data:
        amendment,
    };
  }

  async listPendingAmendments() {
    const rows =
      await this.prisma.contractAmendment.findMany({
        where: {
          status:
            ContractAmendmentStatus.PENDING,
        },

        include: {
          contract: {
            include: {
              scheduleDays: true,
              pricingSnapshot: true,
            },
          },
        },

        orderBy: {
          createdAt: 'asc',
        },
      });

    return {
      success: true,
      data:
        rows,
    };
  }

  async approveAmendment(
    amendmentId: string,
    staffUserId: string,
    dto: ReviewContractDto,
  ) {
    const amendment =
      await this.prisma.contractAmendment.findUnique({
        where: {
          id:
            amendmentId,
        },

        include: {
          contract: {
            include: {
              scheduleDays: true,
            },
          },
        },
      });

    if (!amendment) {
      throw new NotFoundException({
        code:
          'CONTRACT_AMENDMENT_NOT_FOUND',

        message:
          'We could not find this contract change request.',
      });
    }

    if (
      amendment.status !==
      ContractAmendmentStatus.PENDING
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_AMENDMENT_REVIEWED',

        message:
          'This contract change has already been reviewed.',
      });
    }

    const proposed =
      amendment.proposedValues as Record<
        string,
        any
      >;

    /*
     * Existing operational work inside the next 48 hours
     * remains protected.
     */
    const effectiveFrom =
      new Date(
        Date.now() +
          48 *
            60 *
            60 *
            1000,
      );

    await this.prisma.$transaction(
      async (tx) => {
        await tx.booking.deleteMany({
          where: {
            contractId:
              amendment.contractId,

            status:
              BookingStatus.SCHEDULED,

            requestedStartAt: {
              gte:
                effectiveFrom,
            },
          },
        });

        await tx.contractSession.deleteMany({
          where: {
            contractId:
              amendment.contractId,

            status:
              ContractSessionStatus.SCHEDULED,

            scheduledStartAt: {
              gte:
                effectiveFrom,
            },
          },
        });

        if (
          Array.isArray(
            proposed.scheduleDays,
          )
        ) {
          await tx.contractScheduleDay.updateMany({
            where: {
              contractId:
                amendment.contractId,
            },

            data: {
              active:
                false,
            },
          });

          for (
            const day of
              proposed.scheduleDays
          ) {
            await tx.contractScheduleDay.upsert({
              where: {
                contractId_dayOfWeek: {
                  contractId:
                    amendment.contractId,

                  dayOfWeek:
                    day.dayOfWeek,
                },
              },

              create: {
                contractId:
                  amendment.contractId,

                dayOfWeek:
                  day.dayOfWeek,

                startTime:
                  day.startTime,

                durationMinutes:
                  day.durationMinutes,

                active:
                  true,
              },

              update: {
                startTime:
                  day.startTime,

                durationMinutes:
                  day.durationMinutes,

                active:
                  true,
              },
            });
          }
        }

        const {
          scheduleDays,
          ...contractData
        } =
          proposed;

        await tx.contract.update({
          where: {
            id:
              amendment.contractId,
          },

          data:
            contractData,
        });

        await tx.contractAmendment.update({
          where: {
            id:
              amendmentId,
          },

          data: {
            status:
              ContractAmendmentStatus.ACCEPTED,

            approvedByStaffId:
              staffUserId,

            approvedAt:
              new Date(),

            effectiveFrom,
          },
        });
      },
    );

    await this.generateRollingSessions(
      amendment.contractId,
    );

    return {
      success: true,

      message:
        'Contract change approved. Future unlocked care dates were updated.',

      data: {
        amendmentId,
        effectiveFrom,
      },
    };
  }

  async rejectAmendment(
    amendmentId: string,
    staffUserId: string,
    dto: ReviewContractDto,
  ) {
    if (
      !dto.notes?.trim()
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_AMENDMENT_REJECTION_REASON_REQUIRED',

        message:
          'Enter a reason before rejecting this contract change.',
      });
    }

    const result =
      await this.prisma.contractAmendment.updateMany({
        where: {
          id:
            amendmentId,

          status:
            ContractAmendmentStatus.PENDING,
        },

        data: {
          status:
            ContractAmendmentStatus.REJECTED,

          approvedByStaffId:
            staffUserId,

          rejectedAt:
            new Date(),

          rejectionReason:
            dto.notes.trim(),
        },
      });

    if (!result.count) {
      throw new BadRequestException({
        code:
          'CONTRACT_AMENDMENT_REVIEWED',

        message:
          'This contract change has already been reviewed.',
      });
    }

    return {
      success: true,
      message:
        'Contract change rejected.',
    };
  }

  // ===========================================================================
  // FULL CONTRACT CANCELLATION
  // ===========================================================================

  async cancelContract(
    clientId: string,
    contractId: string,
    dto: ReviewContractDto,
  ) {
    const reason =
      dto.notes?.trim();

    if (
      !reason ||
      reason.length < 3
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_CANCELLATION_REASON_REQUIRED',

        message:
          'Enter a reason before cancelling this contract.',
      });
    }

    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id:
            contractId,
          clientId,
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',

        message:
          'We could not find this contract.',
      });
    }

    const closedContractStatuses:
      ContractStatus[] = [
        ContractStatus.CANCELLED,
        ContractStatus.TERMINATED,
        ContractStatus.COMPLETED,
      ];

    if (
      closedContractStatuses.includes(
        contract.status,
      )
    ) {
      return {
        success: true,
        message:
          'This contract is already closed.',
      };
    }

    const now =
      new Date();

    const operationsLockAt =
      new Date(
        now.getTime() +
          48 *
            60 *
            60 *
            1000,
      );

    await this.prisma.$transaction(
      async (tx) => {
        await tx.booking.updateMany({
          where: {
            contractId,

            status:
              BookingStatus.SCHEDULED,

            requestedStartAt: {
              gte:
                operationsLockAt,
            },
          },

          data: {
            status:
              BookingStatus.CANCELLED,

            cancelledAt:
              now,

            cancelledById:
              clientId,

            cancellationReason:
              reason,
          },
        });

        await tx.contractSession.updateMany({
          where: {
            contractId,

            status:
              ContractSessionStatus.SCHEDULED,

            scheduledStartAt: {
              gte:
                operationsLockAt,
            },
          },

          data: {
            status:
              ContractSessionStatus.CANCELLED_BY_CLIENT,

            clientCancelledAt:
              now,

            clientCancellationReason:
              reason,

            failureReason:
              ContractFailureReason.CLIENT_CANCELLED,
          },
        });

        await tx.contract.update({
          where: {
            id:
              contractId,
          },

          data: {
            status:
              ContractStatus.CANCELLED,

            cancelledAt:
              now,

            cancellationReason:
              reason,
          },
        });

        await tx.contractAmendment.updateMany({
          where: {
            contractId,

            status:
              ContractAmendmentStatus.PENDING,
          },

          data: {
            status:
              ContractAmendmentStatus.CANCELLED,
          },
        });
      },
    );

    return {
      success: true,

      message:
        'Your contract was cancelled. Care already inside the operations window was left for Caretake to resolve safely.',
    };
  }

  // ===========================================================================
  // CLIENT LIST
  // ===========================================================================

  async listClientContracts(
    clientId: string,
  ) {
    const rows =
      await this.prisma.contract.findMany({
        where: {
          clientId,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },

          pricingSnapshot:
            true,

          serviceLocation:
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

        orderBy: {
          createdAt:
            'desc',
        },
      });

    return {
      success: true,
      data:
        rows,
    };
  }

  // ===========================================================================
  // STAFF QUEUES
  // ===========================================================================

  async listPending() {
    const rows =
      await this.prisma.contract.findMany({
        where: {
          status:
            ContractStatus.PENDING_STAFF_APPROVAL,
        },

        include: {
          scheduleDays: true,
          pricingSnapshot: true,
          serviceLocation: true,
        },

        orderBy: {
          createdAt:
            'asc',
        },
      });

    return {
      success: true,
      data:
        rows,
    };
  }

  async listReliefNeeded() {
    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          status:
            ContractSessionStatus.RELIEF_MATCHING,
        },

        include: {
          contract: {
            select: {
              id: true,
              publicCode: true,
              recipientName: true,
              serviceType: true,
            },
          },

          booking: {
            select: {
              id: true,
              publicCode: true,
              requestedStartAt: true,
              status: true,
            },
          },
        },

        orderBy: {
          scheduledStartAt:
            'asc',
        },
      });

    return {
      success: true,
      data:
        rows,
    };
  }

    // ===========================================================================
  // STAFF APPROVAL
  // ===========================================================================

  async approve(
    contractId: string,
    staffUserId: string,
    dto: ReviewContractDto,
  ) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id: contractId,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },

          pricingSnapshot: true,
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code: 'CONTRACT_NOT_FOUND',

        message:
          'We could not find this contract request.',
      });
    }

    if (
      contract.status !==
      ContractStatus.PENDING_STAFF_APPROVAL
    ) {
      throw new BadRequestException({
        code: 'CONTRACT_REVIEW_LOCKED',

        message:
          'This contract request has already been reviewed.',
      });
    }

    /*
     * Re-check current product availability at staff approval.
     *
     * IMPORTANT:
     * This does NOT recalculate the client's contract price.
     *
     * The PricingSnapshot created when the client submitted the
     * contract remains the immutable commercial agreement.
     *
     * We only make sure that Caretake has not disabled this
     * duration/frequency before staff approves the request.
     */
    const activePolicy =
      await this.prisma.pricingPolicy.findFirst({
        where: {
          status:
            PricingPolicyStatus.ACTIVE,
        },

        orderBy: {
          version: 'desc',
        },
      });

    if (!activePolicy) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_NOT_AVAILABLE',

        message:
          'Contract pricing is temporarily unavailable.',
      });
    }

    const rules =
      parseContractPricingRules(
        activePolicy.contractPricingRules,
      );

    if (
      !rules.durations[
        contract.duration
      ] ||
      !rules.frequencies[
        contract.frequency
      ]
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_OPTION_NOT_AVAILABLE',

        message:
          'This contract configuration is no longer available under the active pricing policy.',
      });
    }

    /*
     * A valid recurring schedule must still exist before staff
     * approval can move the agreement forward.
     */
    const requiredDays =
      contract.frequency ===
      ContractFrequency.THREE_DAYS_WEEK
        ? 3
        : 5;

    if (
      contract.scheduleDays.length !==
      requiredDays
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DAY_COUNT_INVALID',

        message:
          `This contract must contain exactly ${requiredDays} active care days before it can be approved.`,
      });
    }

    if (!contract.pricingSnapshot) {
      throw new BadRequestException({
        code:
          'CONTRACT_PRICING_SNAPSHOT_MISSING',

        message:
          'This contract does not have a valid pricing snapshot and cannot be approved.',
      });
    }

    const now =
      new Date();

    /*
     * Staff approval is NOT contract activation.
     *
     * Correct lifecycle:
     *
     * PENDING_STAFF_APPROVAL
     *        |
     *        | staff approves
     *        v
     * PENDING_CT_CONFIRMATION
     *        |
     *        | primary caretaker matched
     *        | caretaker accepts
     *        v
     * ACTIVE
     *
     * Therefore:
     *
     * - do NOT set activatedAt here
     * - do NOT set caretakerAcceptedAt here
     * - do NOT generate ContractSessions here
     *
     * ContractOperationsService.caretakerAcceptContract()
     * owns the PENDING_CT_CONFIRMATION -> ACTIVE transition.
     */
    const changed =
      await this.prisma.contract.updateMany({
        where: {
          id: contract.id,

          status:
            ContractStatus.PENDING_STAFF_APPROVAL,
        },

        data: {
          status:
            ContractStatus.PENDING_CLIENT_PAYMENT,

          approvedById:
            staffUserId,

          approvedAt:
            now,

          approvalNotes:
            dto.notes?.trim() ||
            null,

          /*
           * Explicitly keep operational activation empty.
           */
          activatedAt:
            null,

          caretakerAcceptedAt:
            null,
        },
      });

    /*
     * Protect against two staff requests reviewing the same
     * contract concurrently.
     */
    if (
      changed.count !==
      1
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_REVIEW_LOCKED',

        message:
          'This contract request has already been reviewed.',
      });
    }

    const result =
      await this.prisma.contract.findUnique({
        where: {
          id: contract.id,
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },
          },

          sessions: {
            orderBy: {
              scheduledStartAt:
                'asc',
            },
          },

          pricingSnapshot:
            true,

          serviceLocation:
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

    /*
 * CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
 *
 * Staff approval freezes the reviewed contract terms.
 * Primary caretaker matching is deliberately blocked until CareTake
 * has independently verified the client's full upfront payment.
 */
return {
  success: true,

  message:
    'Contract approved. Full payment to CareTake is required before caretaker matching begins.',

  data:
    result,
};
  }

  async reject(
    contractId: string,
    staffUserId: string,
    dto: ReviewContractDto,
  ) {
    if (
      !dto.notes?.trim()
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_REJECTION_REASON_REQUIRED',

        message:
          'Enter a reason before rejecting this contract request.',
      });
    }

    const current =
      await this.prisma.contract.findUnique({
        where: {
          id:
            contractId,
        },

        select: {
          status: true,
        },
      });

    if (!current) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',

        message:
          'We could not find this contract request.',
      });
    }

    if (
      current.status !==
      ContractStatus.PENDING_STAFF_APPROVAL
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_REVIEW_LOCKED',

        message:
          'This contract request has already been reviewed.',
      });
    }

    const now =
      new Date();

    const changed =
      await this.prisma.contract.update({
        where: {
          id:
            contractId,
        },

        data: {
          status:
            ContractStatus.CANCELLED,

          approvedById:
            staffUserId,

          approvedAt:
            now,

          approvalNotes:
            dto.notes.trim(),

          cancelledAt:
            now,

          cancellationReason:
            dto.notes.trim(),
        },
      });

    return {
      success: true,

      message:
        'Contract request rejected.',

      data:
        changed,
    };
  }

  // ===========================================================================
  // ROLLING CONTRACT SESSION GENERATION
  // ===========================================================================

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
              active: true,
            },
          },
        },
      });

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',

        message:
          'We could not find this contract.',
      });
    }

    if (
      contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_NOT_ACTIVE',

        message:
          'Only active contracts generate care dates.',
      });
    }

    const now =
      new Date();

    /*
     * Determine "today" using the Uganda calendar rather than
     * the server's timezone or UTC calendar date.
     */
    const today =
      this.ugandaDateOnly(
        now,
      );

    const generationStart =
      today >
      contract.startDate
        ? today
        : contract.startDate;

    /*
     * generationStart is a UTC-midnight DATE KEY, therefore
     * adding whole UTC days is correct for this date-key model.
     *
     * Uganda has no DST, so the MVP1 offset remains stable.
     */
    const rollingEnd =
      new Date(
        generationStart.getTime() +
          CONTRACT_SESSION_ROLLING_DAYS *
            86_400_000,
      );

    const generationEnd =
      rollingEnd <
      contract.endDate
        ? rollingEnd
        : contract.endDate;

    if (
      generationStart >
      generationEnd
    ) {
      return {
        success: true,
        created: 0,
        existing: 0,
      };
    }

    const occurrences =
      this.expandSessions(
        generationStart,
        generationEnd,
        contract.scheduleDays,
      );

    let created =
      0;

    let existing =
      0;

    for (
      const occurrence of
        occurrences
    ) {
      const found =
        await this.prisma.contractSession.findFirst({
          where: {
            contractId:
              contract.id,

            serviceDate:
              occurrence.serviceDate,
          },

          select: {
            id: true,
          },
        });

      if (found) {
        existing +=
          1;

        continue;
      }

      await this.prisma.contractSession.create({
        data: {
          contractId:
            contract.id,

          scheduleDayId:
            occurrence.scheduleDayId,

          serviceDate:
            occurrence.serviceDate,

          scheduledStartAt:
            occurrence.start,

          scheduledEndAt:
            occurrence.end,

          assignedCaretakerId:
            contract.primaryCaretakerId,

          isReliefCaretaker:
            false,

          status:
            ContractSessionStatus.SCHEDULED,
        },
      });

      created +=
        1;
    }

    return {
      success: true,
      created,
      existing,
      horizonStart:
        generationStart,
      horizonEnd:
        generationEnd,
    };
  }

  // ===========================================================================
  // VALIDATE EDIT/AMENDMENT PATCH
  // ===========================================================================

  private async validateContractPatch(
    clientId: string,
    contract: any,
    dto: UpdateContractRequestDto,
  ) {
    const contractData:
      Record<string, any> =
        {};

    if (
      dto.frequency !==
        undefined &&
      dto.frequency !==
        contract.frequency
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_FREQUENCY_CHANGE_REQUIRES_NEW_REQUEST',

        message:
          'Changing between a 3-day and 5-day contract requires a new contract request so Caretake can apply the correct weekly price.',
      });
    }

    if (
      dto.recipientName !==
      undefined
    ) {
      contractData.recipientName =
        dto.recipientName.trim();
    }

    if (
      dto.serviceType !==
      undefined
    ) {
      contractData.serviceType =
        dto.serviceType;
    }

    if (
      dto.serviceLocationId !==
      undefined
    ) {
      const location =
        await this.prisma.serviceLocation.findFirst({
          where: {
            id:
              dto.serviceLocationId,

            ownerId:
              clientId,
          },

          select: {
            id: true,
          },
        });

      if (!location) {
        throw new BadRequestException({
          code:
            'LOCATION_NOT_AVAILABLE',

          message:
            'This care location is not available for your account. Please confirm the location again.',
        });
      }

      contractData.serviceLocationId =
        dto.serviceLocationId;
    }

    if (
      dto.startDate !==
      undefined
    ) {
      contractData.startDate =
        this.dateOnly(
          dto.startDate,
        );
    }

    if (
      dto.endDate !==
      undefined
    ) {
      contractData.endDate =
        this.dateOnly(
          dto.endDate,
        );
    }

    if (
      dto.sameCaretakerPreferred !==
      undefined
    ) {
      contractData.sameCaretakerPreferred =
        dto.sameCaretakerPreferred;
    }

    if (
      dto.notes !==
      undefined
    ) {
      contractData.specialInstructions =
        dto.notes.trim() ||
        null;
    }

    if (
      dto.activityNames !==
      undefined
    ) {
      const serviceType =
        dto.serviceType ??
        contract.serviceType;

      const activities =
        await this.activityPolicy.validateBookingActivities(
          serviceType,
          dto.activityNames,
        );

      contractData.activityNames =
        activities.map(
          (value) =>
            value.title,
        );
    }

    let scheduleDays:
      ContractScheduleInput[] |
      undefined;

    if (
      dto.scheduleDays !==
      undefined
    ) {
      const frequency =
        dto.frequency ??
        contract.frequency;

      const required =
        frequency ===
        ContractFrequency.THREE_DAYS_WEEK
          ? 3
          : 5;

      const uniqueDays =
        new Set(
          dto.scheduleDays.map(
            (value) =>
              value.dayOfWeek,
          ),
        );

      if (
        dto.scheduleDays.length !==
          required ||
        uniqueDays.size !==
          required
      ) {
        throw new BadRequestException({
          code:
            'CONTRACT_DAY_COUNT_INVALID',

          message:
            `Choose exactly ${required} different care days for this contract.`,
        });
      }

      const activePolicy =
        await this.prisma.pricingPolicy.findFirst({
          where: {
            status:
              PricingPolicyStatus.ACTIVE,
          },

          orderBy: {
            version:
              'desc',
          },
        });

      if (!activePolicy) {
        throw new BadRequestException({
          code:
            'CONTRACT_PRICING_NOT_AVAILABLE',

          message:
            'Contract pricing is temporarily unavailable.',
        });
      }

      scheduleDays =
        dto.scheduleDays.map(
          (day) => {
            const durationMinutes =
              this.careWindowDurationMinutes(
                day.startTime,
                day.endTime,
              );

            if (
              durationMinutes >
                540
            ) {
              throw new BadRequestException({
                code:
                  'CONTRACT_DAILY_TIME_INVALID',

                message:
                  `Choose a valid continuous care shift of no more than 9 hours for ${this.friendlyDay(
                    day.dayOfWeek,
                  )}.`,
              });
            }

            if (
              durationMinutes <
              activePolicy.contractMinimumDailyMinutes
            ) {
              throw new BadRequestException({
                code:
                  'CONTRACT_DAILY_DURATION_TOO_SHORT',

                message:
                  `Contract care requires at least ${activePolicy.contractMinimumDailyMinutes} minutes per service day.`,
              });
            }

            return {
              dayOfWeek:
                day.dayOfWeek,

              startTime:
                day.startTime,

              durationMinutes,

              active:
                true,
            };
          },
        );

      contractData.dailyDurationMinutes =
        Math.max(
          ...scheduleDays.map(
            (value) =>
              value.durationMinutes,
          ),
        );
    }

    const start =
      contractData.startDate ??
      contract.startDate;

    const end =
      contractData.endDate ??
      contract.endDate;

    if (
      end <=
      start
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DATE_RANGE_INVALID',

        message:
          'Choose an end date after the contract start date.',
      });
    }

    return {
      contractData,
      scheduleDays,
    };
  }

  // ===========================================================================
  // HELPERS
  // ===========================================================================

  private amendmentType(
    dto: RequestContractAmendmentDto,
  ) {
    if (
      dto.scheduleDays ||
      dto.frequency
    ) {
      return ContractAmendmentType.DAYS;
    }

    if (
      dto.serviceLocationId
    ) {
      return ContractAmendmentType.LOCATION;
    }

    return ContractAmendmentType.OTHER;
  }

  private contractValues(
    contract: any,
  ) {
    return {
      serviceType:
        contract.serviceType,

      recipientName:
        contract.recipientName,

      serviceLocationId:
        contract.serviceLocationId,

      frequency:
        contract.frequency,

      startDate:
        contract.startDate,

      endDate:
        contract.endDate,

      activityNames:
        contract.activityNames,

      sameCaretakerPreferred:
        contract.sameCaretakerPreferred,

      specialInstructions:
        contract.specialInstructions,

      scheduleDays:
        contract.scheduleDays.map(
          (day: any) => ({
            dayOfWeek:
              day.dayOfWeek,

            startTime:
              day.startTime,

            durationMinutes:
              day.durationMinutes,

            active:
              day.active,
          }),
        ),
    };
  }

  /**
   * Converts an input contract date into our UTC-midnight
   * calendar-date key.
   *
   * This does NOT mean midnight UTC is the physical beginning
   * of care in Uganda. It is only the database representation
   * of a contract calendar date.
   */
  private dateOnly(
    value: string,
  ) {
    const date =
      new Date(
        `${value.slice(
          0,
          10,
        )}T00:00:00.000Z`,
      );

    if (
      Number.isNaN(
        date.getTime(),
      )
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DATE_INVALID',

        message:
          'Choose a valid contract date.',
      });
    }

    return date;
  }

  /**
   * Returns the Uganda calendar date containing the supplied
   * physical instant, represented as our UTC-midnight DATE KEY.
   *
   * Example:
   *
   * physical instant:
   * 2026-09-05T22:30:00Z
   *
   * Uganda:
   * 2026-09-06 01:30 EAT
   *
   * returned date key:
   * 2026-09-06T00:00:00Z
   */
  private ugandaDateOnly(
    instant: Date,
  ) {
    const ugandaClock =
      new Date(
        instant.getTime() +
          UGANDA_UTC_OFFSET_MS,
      );

    return new Date(
      Date.UTC(
        ugandaClock.getUTCFullYear(),
        ugandaClock.getUTCMonth(),
        ugandaClock.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
    );
  }

  /**
   * Returns the duration of one continuous CareTake contract shift.
   *
   * Same-day:
   *   08:00 -> 12:00 = 240 minutes
   *
   * Overnight:
   *   22:00 -> 03:00 = 300 minutes
   *
   * Start and end cannot be identical because MVP1 does not
   * interpret that as a 24-hour shift.
   */
  private careWindowDurationMinutes(
    startTime: string,
    endTime: string,
  ) {
    const startMinutes =
      this.minutes(
        startTime,
      );

    const endMinutes =
      this.minutes(
        endTime,
      );

    if (
      startMinutes ===
      endMinutes
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DAILY_TIME_INVALID',

        message:
          'Contract care start and end times cannot be the same.',
      });
    }

    if (
      endMinutes >
      startMinutes
    ) {
      return (
        endMinutes -
        startMinutes
      );
    }

    /*
     * Overnight continuous shift.
     *
     * Example:
     *
     * 22:00 -> 03:00
     *
     * 120 minutes until midnight
     * + 180 minutes after midnight
     * = 300 minutes.
     */
    return (
      24 * 60 -
      startMinutes +
      endMinutes
    );
  }


  private minutes(
    value: string,
  ) {
    const [
      hour,
      minute,
    ] =
      value
        .split(':')
        .map(Number);

    if (
      !Number.isFinite(
        hour,
      ) ||
      !Number.isFinite(
        minute,
      ) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_TIME_INVALID',

        message:
          'Choose a valid contract care time.',
      });
    }

    return (
      hour *
        60 +
      minute
    );
  }

  private friendlyDay(
    day: DayOfWeek,
  ) {
    return (
      day[0] +
      day
        .slice(1)
        .toLowerCase()
    );
  }

  private contractDuration(
    start: Date,
    end: Date,
  ) {
    const days =
      Math.ceil(
        (
          end.getTime() -
          start.getTime()
        ) /
          86_400_000,
      );

    if (
      days <=
      31
    ) {
      return ContractDuration.ONE_MONTH;
    }

    if (
      days <=
      62
    ) {
      return ContractDuration.TWO_MONTHS;
    }

    if (
      days <=
      93
    ) {
      return ContractDuration.THREE_MONTHS;
    }

    throw new BadRequestException({
      code:
        'CONTRACT_DURATION_OUT_OF_RANGE',

      message:
        'Contracts can currently run for up to 3 months.',
    });
  }

  /**
   * Expands recurring contract schedule rules into concrete
   * Uganda-local occurrences represented as UTC instants.
   *
   * Contract start/end dates:
   *   UTC-midnight DATE KEYS representing Uganda dates.
   *
   * ContractScheduleDay.startTime:
   *   Uganda-local wall-clock HH:mm.
   *
   * ContractSession.scheduledStartAt/endAt:
   *   physical UTC instants.
   */
  private expandSessions(
    start: Date,
    end: Date,
    days: Array<{
      id: string;
      dayOfWeek: DayOfWeek;
      startTime: string;
      durationMinutes: number;
    }>,
  ) {
    const result: Array<{
      scheduleDayId: string;
      serviceDate: Date;
      start: Date;
      end: Date;
    }> = [];

    for (
      const day of
        days
    ) {
      /*
       * Always normalize the cursor to the DATE KEY convention.
       */
      const cursor =
        new Date(
          Date.UTC(
            start.getUTCFullYear(),
            start.getUTCMonth(),
            start.getUTCDate(),
            0,
            0,
            0,
            0,
          ),
        );

      /*
       * Find the first matching Uganda calendar weekday.
       *
       * Because the cursor is a date key, getUTCDay() gives us
       * the weekday represented by that key.
       */
      while (
        cursor.getUTCDay() !==
        DAY_INDEX[
          day.dayOfWeek
        ]
      ) {
        cursor.setUTCDate(
          cursor.getUTCDate() +
            1,
        );
      }

      while (
        cursor.getTime() <=
        end.getTime()
      ) {
        const [
          hour,
          minute,
        ] =
          day.startTime
            .split(':')
            .map(Number);

        const serviceDate =
          new Date(
            Date.UTC(
              cursor.getUTCFullYear(),
              cursor.getUTCMonth(),
              cursor.getUTCDate(),
              0,
              0,
              0,
              0,
            ),
          );

        /*
         * Interpret HH:mm as Uganda-local wall-clock time.
         *
         * We first construct the equivalent wall-clock fields
         * using Date.UTC, then subtract Uganda's +03:00 offset
         * to obtain the real UTC instant.
         *
         * Example:
         *
         * Uganda date/time:
         * 2026-09-07 08:00
         *
         * wallClockAsUtc:
         * 2026-09-07T08:00:00Z
         *
         * minus 3 hours:
         * 2026-09-07T05:00:00Z
         *
         * PostgreSQL stores the latter instant.
         */
        const wallClockAsUtc =
          Date.UTC(
            cursor.getUTCFullYear(),
            cursor.getUTCMonth(),
            cursor.getUTCDate(),
            hour,
            minute,
            0,
            0,
          );

        const scheduledStartAt =
          new Date(
            wallClockAsUtc -
              UGANDA_UTC_OFFSET_MS,
          );

        const scheduledEndAt =
          new Date(
            scheduledStartAt.getTime() +
              day.durationMinutes *
                60_000,
          );

        result.push({
          scheduleDayId:
            day.id,

          serviceDate,

          start:
            scheduledStartAt,

          end:
            scheduledEndAt,
        });

        cursor.setUTCDate(
          cursor.getUTCDate() +
            7,
        );
      }
    }

    return result.sort(
      (
        left,
        right,
      ) =>
        left.start.getTime() -
        right.start.getTime(),
    );
  }

    // ===========================================================================
  // CARETAKER CONTRACT LIST
  // ===========================================================================

  async listCaretakerContracts(
    caretakerUserId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId:
            caretakerUserId,
        },

        select: {
          id: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException({
        code:
          'CARETAKER_PROFILE_NOT_FOUND',

        message:
          'We could not find your caretaker profile.',
      });
    }

    const rows =
      await this.prisma.contract.findMany({
        // CONTRACT_RELIEF_PARTICIPANT_LIST_V1
        where: {
          OR: [
            {
              primaryCaretakerId:
                caretaker.id,
            },

            {
              sessions: {
                some: {
                  assignedCaretakerId:
                    caretaker.id,
                },
              },
            },
          ],
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },

            orderBy: {
              dayOfWeek:
                'asc',
            },
          },

          pricingSnapshot:
            true,

          serviceLocation:
            true,

          sessions: {
            where: {
              assignedCaretakerId:
                caretaker.id,
            },

            orderBy: {
              scheduledStartAt:
                'asc',
            },

            include: {
              booking: {
                select: {
                  id: true,
                  publicCode: true,
                  status: true,
                },
              },
            },
          },
        },

        orderBy: {
          createdAt:
            'desc',
        },
      });

    return {
      success: true,

      data:
        rows.map(
          (contract) =>
            this.caretakerContractProjection(
              contract,
            ),
        ),
    };
  }

  // ===========================================================================
  // CARETAKER CONTRACT DETAIL
  // ===========================================================================

  async getCaretakerContract(
    caretakerUserId: string,
    contractId: string,
  ) {
    const cleanContractId =
      contractId?.trim();

    if (
      !cleanContractId ||
      cleanContractId ===
        'index' ||
      cleanContractId ===
        'undefined' ||
      cleanContractId ===
        'null'
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_ID_INVALID',

        message:
          'A valid contract ID is required.',
      });
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId:
            caretakerUserId,
        },

        select: {
          id: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException({
        code:
          'CARETAKER_PROFILE_NOT_FOUND',

        message:
          'We could not find your caretaker profile.',
      });
    }

    const contract =
      await this.prisma.contract.findFirst({
        // CONTRACT_RELIEF_PARTICIPANT_DETAIL_V1
        where: {
          id:
            cleanContractId,

          OR: [
            {
              primaryCaretakerId:
                caretaker.id,
            },

            {
              sessions: {
                some: {
                  assignedCaretakerId:
                    caretaker.id,
                },
              },
            },
          ],
        },

        include: {
          scheduleDays: {
            where: {
              active: true,
            },

            orderBy: {
              dayOfWeek:
                'asc',
            },
          },

          pricingSnapshot:
            true,

          serviceLocation:
            true,

          sessions: {
            orderBy: {
              scheduledStartAt:
                'asc',
            },

            include: {
              assignedCaretaker: {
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

              booking: {
                select: {
                  id: true,
                  publicCode: true,
                  status: true,
                },
              },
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

    if (!contract) {
      throw new NotFoundException({
        code:
          'CONTRACT_NOT_FOUND',

        message:
          'This contract is not available to your caretaker account.',
      });
    }

    const visibleContractForCaretaker =
      contract.primaryCaretakerId ===
      caretaker.id
        ? contract
        : {
            ...contract,

            sessions:
              contract.sessions.filter(
                session =>
                  session.assignedCaretakerId ===
                  caretaker.id,
              ),
          };

    return {
      success: true,

      data:
        this.caretakerContractProjection(
          visibleContractForCaretaker,
        ),
    };
  }


    // ===========================================================================
  // CARETAKER CONTRACT PROJECTION
  // ===========================================================================

  private caretakerContractProjection(
  contract: any,
) {
  const needsResponse =
    contract.status ===
    ContractStatus.PENDING_CT_CONFIRMATION;

  const active =
    contract.status ===
    ContractStatus.ACTIVE;

  const bucket =
    needsResponse
      ? 'NEEDS_RESPONSE'
      : active
        ? 'ACTIVE'
        : 'PAST';

  const sessions =
    (contract.sessions ?? []).map(
      (session: any) => {
        const terminal =
          session.status ===
            ContractSessionStatus.CANCELLED_BY_CLIENT ||
          session.status ===
            ContractSessionStatus.SERVICE_FAILURE ||
          session.status ===
            ContractSessionStatus.COMPLETED;

        const reliefInProgress =
          session.status ===
            ContractSessionStatus.RELIEF_REQUESTED ||
          session.status ===
            ContractSessionStatus.RELIEF_MATCHING;

        /*
         * Keep this aligned with
         * ContractOperationsService.requestRelief().
         *
         * MVP1 relief is a pre-materialization operation.
         * Once Booking exists, operational reassignment owns
         * caretaker changes instead.
         */
        const timeChangeInProgress =
          session.status ===
            ContractSessionStatus.TIME_CHANGE_REQUESTED;

        const canRequestRelief =
          active &&
          !terminal &&
          !reliefInProgress &&
          !timeChangeInProgress &&
          !session.booking;

        /*
         * A materialized Booking means this occurrence has entered
         * the normal operational care pipeline.
         *
         * The mobile app can use booking.id to open Active Care.
         * The Active Care endpoint remains responsible for enforcing
         * the exact booking/session lifecycle permissions.
         */
        const canOpenActiveCare =
          active &&
          !terminal &&
          Boolean(
            session.booking?.id,
          );

        return {
          ...session,

          actions: {
            canRequestRelief,

            canOpenActiveCare,

            canAcceptTimeChange:
              active &&
              session.status ===
                ContractSessionStatus.TIME_CHANGE_REQUESTED &&
              Boolean(
                session.requestedStartAt,
              ) &&
              !session.booking,

            canDeclineTimeChange:
              active &&
              session.status ===
                ContractSessionStatus.TIME_CHANGE_REQUESTED &&
              Boolean(
                session.requestedStartAt,
              ) &&
              !session.booking,
          },
        };
      },
    );

  return {
    id:
      contract.id,

    publicCode:
      contract.publicCode,

    status:
      contract.status,

    bucket,

    /*
     * Contract-level actions.
     *
     * The API mutation remains authoritative; these flags exist
     * so mobile does not need to reproduce contract lifecycle
     * rules merely to decide which controls to display.
     */
    actions: {
      canAccept:
        needsResponse,

      canDecline:
        needsResponse,
    },

    recipientName:
      contract.recipientName,

    serviceType:
      contract.serviceType,

    duration:
      contract.duration,

    frequency:
      contract.frequency,

    startDate:
      contract.startDate,

    endDate:
      contract.endDate,

    dailyDurationMinutes:
      contract.dailyDurationMinutes,

    sameCaretakerPreferred:
      contract.sameCaretakerPreferred,

    specialInstructions:
      contract.specialInstructions ??
      null,

    activityNames:
      contract.activityNames ??
      [],

    carePlanSnapshot:
      contract.carePlanSnapshot ??
      null,

    clientAcceptedAt:
      contract.clientAcceptedAt ??
      null,

    caretakerAcceptedAt:
      contract.caretakerAcceptedAt ??
      null,

    scheduleDays:
      contract.scheduleDays ??
      [],

    pricingSnapshot:
      contract.pricingSnapshot
        ? {
            currency:
              contract.pricingSnapshot.currency,

            finalAmount:
              contract.pricingSnapshot.finalAmount,
          }
        : null,

    serviceLocation:
      contract.serviceLocation ??
      null,

    sessions,

    amendments:
      contract.amendments ??
      [],
  };
}
}
