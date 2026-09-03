import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  AssignmentType,
  AvailabilityStatus,
  BookingMode,
  BookingStatus,
  CaretakerStatus,
  ContractSessionStatus,
  ContractStatus,
  MatchingPreference,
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

@Injectable()
export class ContractOperationsService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async matchPrimaryCaretaker(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    if (role !== Role.CLIENT) {
      throw new ForbiddenException(
        'Only the client can request automatic primary-caretaker matching',
      );
    }

    const contract =
      await this.prisma.contract.findFirst({
        where: {
          id: contractId,
          clientId: userId,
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
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      contract.status !==
      ContractStatus.PENDING_CT_CONFIRMATION
    ) {
      throw new BadRequestException(
        `Primary matching is not available from ${contract.status}`,
      );
    }

    if (!contract.clientAcceptedAt) {
      throw new BadRequestException(
        'Client must accept the contract before matching',
      );
    }

    if (contract.primaryCaretakerId) {
      return {
        success: true,
        message:
          'A primary caretaker is already selected and is waiting to confirm the contract',
        data: {
          caretakerId:
            contract.primaryCaretakerId,
        },
      };
    }

    const candidates =
      await this.findContractCandidates({
        serviceType:
          contract.serviceType,
        scheduleDays:
          contract.scheduleDays,
        startDate:
          contract.startDate,
        endDate:
          contract.endDate,
        excludeCaretakerIds:
          [],
      });

    if (candidates.length === 0) {
      return {
        success: false,
        reason:
          'NO_ELIGIBLE_PRIMARY_CARETAKER',
        message:
          'No eligible caretaker currently covers the full contract schedule. Manager intervention is required.',
      };
    }

    const selected =
      candidates[0];

    const updated =
      await this.prisma.contract.update({
        where: {
          id:
            contract.id,
        },
        data: {
          primaryCaretakerId:
            selected.id,
        },
        include: {
          primaryCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,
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

    return {
      success: true,
      message:
        'A primary caretaker was selected. The caretaker must confirm before the contract becomes active.',
      data: {
        contract:
          updated,
        matchingScore:
          selected.score,
      },
    };
  }

  async matchReliefCaretaker(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    await this.assertContractParticipant(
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
        include: {
          contract: true,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.status !==
        ContractSessionStatus.RELIEF_REQUESTED &&
      row.status !==
        ContractSessionStatus.RELIEF_MATCHING
    ) {
      throw new BadRequestException(
        `Relief matching is not available from ${row.status}`,
      );
    }

    const exclude =
      [
        row.contract
          .primaryCaretakerId,
        row.assignedCaretakerId,
      ].filter(
        (value): value is string =>
          Boolean(value),
      );

    const candidates =
      await this.findSingleDateCandidates({
        serviceType:
          row.contract.serviceType,
        startAt:
          row.scheduledStartAt,
        endAt:
          row.scheduledEndAt,
        excludeCaretakerIds:
          exclude,
      });

    if (candidates.length === 0) {
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          status:
            ContractSessionStatus.RELIEF_MATCHING,
        },
      });

      return {
        success: false,
        reason:
          'NO_ELIGIBLE_RELIEF_CARETAKER',
        message:
          'No eligible relief caretaker is currently available. Manager intervention is required.',
      };
    }

    const selected =
      candidates[0];

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          assignedCaretakerId:
            selected.id,
          isReliefCaretaker:
            true,
          status:
            ContractSessionStatus.RELIEF_MATCHING,
        },
        include: {
          assignedCaretaker: {
            select: {
              id: true,
              publicCode: true,
              rating: true,
              totalJobs: true,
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

    return {
      success: true,
      message:
        role === Role.CLIENT
          ? 'Relief caretaker found. Review and approve the replacement.'
          : 'Relief caretaker found. Client approval is required.',
      data: {
        contractSession:
          updated,
        matchingScore:
          selected.score,
      },
    };
  }

  async approveReliefCaretaker(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    if (role !== Role.CLIENT) {
      throw new ForbiddenException(
        'Only the client can approve a relief caretaker',
      );
    }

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
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (
      row.status !==
        ContractSessionStatus.RELIEF_MATCHING ||
      !row.isReliefCaretaker ||
      !row.assignedCaretakerId
    ) {
      throw new BadRequestException(
        'There is no relief caretaker awaiting approval',
      );
    }

    await this.assertNoOperationalConflict(
      row.assignedCaretakerId,
      row.scheduledStartAt,
      row.scheduledEndAt,
      row.id,
    );

    const updated =
      await this.prisma.contractSession.update({
        where: {
          id:
            row.id,
        },
        data: {
          reliefApprovedAt:
            new Date(),
          status:
            ContractSessionStatus.CONFIRMED,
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
        },
      });

    return {
      success: true,
      message:
        'Relief caretaker approved for this service date',
      data:
        updated,
    };
  }

  async materializeContractSession(
    userId: string,
    role: Role,
    contractId: string,
    contractSessionId: string,
  ) {
    await this.assertContractParticipant(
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
        include: {
          contract: true,
          booking: {
            include: {
              assignments: true,
              session: true,
            },
          },
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    if (row.booking) {
      return {
        success: true,
        idempotent: true,
        message:
          'Contract service date is already materialized',
        data:
          row.booking,
      };
    }

    if (
      row.contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Only active contracts can create bookings',
      );
    }

    if (
      row.status ===
        ContractSessionStatus.CANCELLED_BY_CLIENT ||
      row.status ===
        ContractSessionStatus.SERVICE_FAILURE ||
      row.status ===
        ContractSessionStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `This service date cannot be materialized from ${row.status}`,
      );
    }

    if (!row.assignedCaretakerId) {
      throw new BadRequestException(
        'A caretaker must be assigned before creating the booking',
      );
    }

    if (
      row.isReliefCaretaker &&
      !row.reliefApprovedAt
    ) {
      throw new BadRequestException(
        'Client must approve the relief caretaker before the booking is created',
      );
    }

    await this.assertNoOperationalConflict(
      row.assignedCaretakerId,
      row.scheduledStartAt,
      row.scheduledEndAt,
      row.id,
    );

    const bookingPublicCode =
      this.generateCode('BK');

    const sessionPublicCode =
      this.generateCode('SS');

    const now =
      new Date();

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const alreadyCreated =
            await tx.booking.findFirst({
              where: {
                contractSessionId:
                  row.id,
              },
              include: {
                assignments: true,
                session: true,
              },
            });

          if (alreadyCreated) {
            return {
              booking:
                alreadyCreated,
              idempotent:
                true,
            };
          }

          const booking =
            await tx.booking.create({
              data: {
                publicCode:
                  bookingPublicCode,
                clientId:
                  row.contract.clientId,
                serviceType:
                  row.contract.serviceType,
                bookingMode:
                  BookingMode.SCHEDULED,
                matchingPreference:
                  MatchingPreference.SPECIFIC_CT,
                preferredCaretakerId:
                  row.assignedCaretakerId,
                requestedStartAt:
                  row.scheduledStartAt,
                requestedDurationMinutes:
                  Math.max(
                    1,
                    Math.round(
                      (
                        row.scheduledEndAt.getTime() -
                        row.scheduledStartAt.getTime()
                      ) /
                        60000,
                    ),
                  ),
                serviceLocationId:
                  row.contract.serviceLocationId,
                specialInstructions:
                  row.contract.specialInstructions,
                status:
                  BookingStatus.CONFIRMED,
                contractId:
                  row.contract.id,
                contractSessionId:
                  row.id,
                confirmedAt:
                  now,
              },
            });

          const assignment =
            await tx.caretakerAssignment.create({
              data: {
                bookingId:
                  booking.id,
                caretakerId:
                  row.assignedCaretakerId!,
                type:
                  row.isReliefCaretaker
                    ? AssignmentType.RELIEF
                    : AssignmentType.PRIMARY_CONTRACT,
                status:
                  AssignmentStatus.ACTIVE,
                scheduledStartAt:
                  row.scheduledStartAt,
                scheduledEndAt:
                  row.scheduledEndAt,
                notes:
                  row.isReliefCaretaker
                    ? 'Approved contract relief assignment'
                    : 'Primary contract assignment',
              },
            });

          const session =
            await tx.session.create({
              data: {
                publicCode:
                  sessionPublicCode,
                bookingId:
                  booking.id,
                clientId:
                  row.contract.clientId,
                caretakerId:
                  row.assignedCaretakerId!,
                status:
                  SessionStatus.UPCOMING,
                scheduledStartAt:
                  row.scheduledStartAt,
                scheduledEndAt:
                  row.scheduledEndAt,
              },
            });

          if (
            row.status !==
            ContractSessionStatus.CONFIRMED
          ) {
            await tx.contractSession.update({
              where: {
                id:
                  row.id,
              },
              data: {
                status:
                  ContractSessionStatus.CONFIRMED,
              },
            });
          }

          return {
            booking: {
              ...booking,
              assignments: [
                assignment,
              ],
              session,
            },
            idempotent:
              false,
          };
        },
      );

    return {
      success: true,
      idempotent:
        result.idempotent,
      message:
        'Contract service date is ready for the normal Caretake session workflow',
      data:
        result.booking,
    };
  }

  private async findContractCandidates(
    input: {
      serviceType: any;
      scheduleDays: Array<{
        dayOfWeek: any;
        startTime: string;
        durationMinutes: number;
      }>;
      startDate: Date;
      endDate: Date;
      excludeCaretakerIds:
        string[];
    },
  ) {
    const candidates =
      await this.prisma.caretakerProfile.findMany({
        where: {
          operationalStatus:
            CaretakerStatus.ACTIVE,
          availabilityStatus: {
            in: [
              AvailabilityStatus.AVAILABLE,
              AvailabilityStatus.OFFLINE,
            ],
          },
          user: {
            status:
              UserStatus.ACTIVE,
            deletedAt:
              null,
          },
          services: {
            some: {
              serviceType:
                input.serviceType,
              active:
                true,
            },
          },
          ...(input.excludeCaretakerIds.length
            ? {
                id: {
                  notIn:
                    input.excludeCaretakerIds,
                },
              }
            : {}),
        },
        include: {
          availabilityRules: {
            where: {
              active:
                true,
            },
          },
          _count: {
            select: {
              primaryContracts:
                true,
              assignments:
                true,
            },
          },
        },
        take: 100,
      });

    const eligible:
      Array<{
        id: string;
        score: number;
      }> = [];

    for (const candidate of candidates) {
      const coversSchedule =
        input.scheduleDays.every(
          (scheduleDay) =>
            candidate.availabilityRules.some(
              (rule) =>
                rule.dayOfWeek ===
                  scheduleDay.dayOfWeek &&
                this.timeWithinRule(
                  scheduleDay.startTime,
                  scheduleDay.durationMinutes,
                  rule.startTime,
                  rule.endTime,
                ),
            ),
        );

      if (!coversSchedule) {
        continue;
      }

      const hasConflict =
        await this.hasContractRangeConflict(
          candidate.id,
          input.startDate,
          input.endDate,
        );

      if (hasConflict) {
        continue;
      }

      const ratingScore =
        Math.max(
          0,
          Math.min(
            5,
            candidate.rating,
          ),
        ) * 10;

      const reliabilityScore =
        Math.max(
          0,
          Math.min(
            100,
            candidate.completionRate,
          ),
        ) * 0.35;

      const workloadPenalty =
        candidate._count.primaryContracts *
          7 +
        candidate._count.assignments *
          0.1;

      eligible.push({
        id:
          candidate.id,
        score:
          ratingScore +
          reliabilityScore -
          workloadPenalty,
      });
    }

    return eligible.sort(
      (a, b) =>
        b.score -
        a.score,
    );
  }

  private async findSingleDateCandidates(
    input: {
      serviceType: any;
      startAt: Date;
      endAt: Date;
      excludeCaretakerIds:
        string[];
    },
  ) {
    const candidates =
      await this.prisma.caretakerProfile.findMany({
        where: {
          operationalStatus:
            CaretakerStatus.ACTIVE,
          availabilityStatus: {
            in: [
              AvailabilityStatus.AVAILABLE,
              AvailabilityStatus.OFFLINE,
            ],
          },
          user: {
            status:
              UserStatus.ACTIVE,
            deletedAt:
              null,
          },
          services: {
            some: {
              serviceType:
                input.serviceType,
              active:
                true,
            },
          },
          ...(input.excludeCaretakerIds.length
            ? {
                id: {
                  notIn:
                    input.excludeCaretakerIds,
                },
              }
            : {}),
        },
        select: {
          id: true,
          rating: true,
          completionRate: true,
          totalJobs: true,
        },
        take: 100,
      });

    const eligible:
      Array<{
        id: string;
        score: number;
      }> = [];

    for (const candidate of candidates) {
      const conflict =
        await this.hasOperationalConflict(
          candidate.id,
          input.startAt,
          input.endAt,
        );

      if (conflict) {
        continue;
      }

      const score =
        Math.max(
          0,
          Math.min(
            5,
            candidate.rating,
          ),
        ) *
          10 +
        Math.max(
          0,
          Math.min(
            100,
            candidate.completionRate,
          ),
        ) *
          0.4 -
        Math.min(
          20,
          candidate.totalJobs *
            0.02,
        );

      eligible.push({
        id:
          candidate.id,
        score,
      });
    }

    return eligible.sort(
      (a, b) =>
        b.score -
        a.score,
    );
  }

  private async hasContractRangeConflict(
    caretakerId: string,
    startDate: Date,
    endDate: Date,
  ) {
    const conflict =
      await this.prisma.contractSession.findFirst({
        where: {
          assignedCaretakerId:
            caretakerId,
          serviceDate: {
            gte:
              startDate,
            lte:
              endDate,
          },
          status: {
            notIn: [
              ContractSessionStatus.CANCELLED_BY_CLIENT,
              ContractSessionStatus.SERVICE_FAILURE,
              ContractSessionStatus.COMPLETED,
            ],
          },
        },
        select: {
          id: true,
        },
      });

    return Boolean(
      conflict,
    );
  }

  private async hasOperationalConflict(
    caretakerId: string,
    startAt: Date,
    endAt: Date,
    excludeContractSessionId?:
      string,
  ) {
    const [
      assignment,
      contractSession,
    ] =
      await Promise.all([
        this.prisma.caretakerAssignment.findFirst({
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
        }),
        this.prisma.contractSession.findFirst({
          where: {
            assignedCaretakerId:
              caretakerId,
            ...(excludeContractSessionId
              ? {
                  id: {
                    not:
                      excludeContractSessionId,
                  },
                }
              : {}),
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
        }),
      ]);

    return Boolean(
      assignment ||
      contractSession,
    );
  }

  private async assertNoOperationalConflict(
    caretakerId: string,
    startAt: Date,
    endAt: Date,
    excludeContractSessionId:
      string,
  ) {
    if (
      await this.hasOperationalConflict(
        caretakerId,
        startAt,
        endAt,
        excludeContractSessionId,
      )
    ) {
      throw new BadRequestException(
        'Caretaker has another assignment during this time',
      );
    }
  }

  private async assertContractParticipant(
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

    if (role === Role.CLIENT) {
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

    if (role === Role.CARETAKER) {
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

      const reliefParticipation =
        await this.prisma.contractSession.findFirst({
          where: {
            contractId,
            assignedCaretakerId:
              caretaker.id,
          },
          select: {
            id: true,
          },
        });

      if (
        contract.primaryCaretakerId !==
          caretaker.id &&
        !reliefParticipation
      ) {
        throw new ForbiddenException(
          'You do not participate in this contract',
        );
      }

      return;
    }

    throw new ForbiddenException(
      'Unsupported role',
    );
  }

  private timeWithinRule(
    requestedStart: string,
    durationMinutes: number,
    ruleStart: string,
    ruleEnd: string,
  ) {
    const start =
      this.timeToMinutes(
        requestedStart,
      );

    const end =
      start +
      durationMinutes;

    return (
      start >=
        this.timeToMinutes(
          ruleStart,
        ) &&
      end <=
        this.timeToMinutes(
          ruleEnd,
        )
    );
  }

  private timeToMinutes(
    value: string,
  ) {
    const [
      hour,
      minute,
    ] =
      value
        .split(':')
        .map(Number);

    return (
      hour *
        60 +
      minute
    );
  }

  private generateCode(
    prefix: string,
  ) {
    return `${prefix}-${randomBytes(
      4,
    )
      .toString('hex')
      .toUpperCase()}`;
  }
}
