import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CaretakerStatus,
  ContractAmendmentStatus,
  ContractAmendmentType,
  ContractSessionStatus,
  ContractStatus,
  DayOfWeek,
  Prisma,
  Role,
  UserStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  ContractService,
} from './contract.service';
import {
  CreateContractAmendmentDto,
} from './dto/create-contract-amendment.dto';
import {
  RejectContractAmendmentDto,
} from './dto/reject-contract-amendment.dto';

type ProposedDay = {
  dayOfWeek: DayOfWeek;
  startTime: string;
  durationMinutes: number;
};

@Injectable()
export class ContractAmendmentService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly contracts:
      ContractService,
  ) {}

  async request(
    userId: string,
    role: Role,
    contractId: string,
    dto: CreateContractAmendmentDto,
  ) {
    const contract =
      await this.assertParticipant(
        userId,
        role,
        contractId,
      );

    if (
      contract.status !==
      ContractStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Only active contracts can be amended',
      );
    }

    const pending =
      await this.prisma.contractAmendment.findFirst({
        where: {
          contractId,
          status:
            ContractAmendmentStatus.PENDING,
        },
        select: {
          id: true,
        },
      });

    if (pending) {
      throw new BadRequestException(
        'This contract already has a pending amendment',
      );
    }

    const effectiveFrom =
      dto.effectiveFrom
        ? new Date(
            dto.effectiveFrom,
          )
        : new Date();

    if (
      Number.isNaN(
        effectiveFrom.getTime(),
      ) ||
      effectiveFrom >
        contract.endDate
    ) {
      throw new BadRequestException(
        'Invalid amendment effective date',
      );
    }

    const previousValues =
      await this.currentValues(
        contractId,
        dto.type,
      );

    await this.validateProposedValues(
      contract,
      dto.type,
      dto.proposedValues,
    );

    const now =
      new Date();

    const amendment =
      await this.prisma.contractAmendment.create({
        data: {
          contractId,
          type:
            dto.type,
          requestedById:
            userId,
          previousValues:
            previousValues as Prisma.InputJsonValue,
          proposedValues:
            dto.proposedValues as Prisma.InputJsonValue,
          reason:
            dto.reason?.trim(),
          effectiveFrom,
          clientAcknowledgedAt:
            role === Role.CLIENT
              ? now
              : null,
          caretakerAcknowledgedAt:
            role === Role.CARETAKER
              ? now
              : null,
        },
      });

    return {
      success: true,
      message:
        'Contract amendment requested. The other party must acknowledge it before staff approval.',
      data:
        amendment,
    };
  }

  async acknowledge(
    userId: string,
    role: Role,
    amendmentId: string,
  ) {
    const amendment =
      await this.prisma.contractAmendment.findUnique({
        where: {
          id:
            amendmentId,
        },
        include: {
          contract:
            true,
        },
      });

    if (!amendment) {
      throw new NotFoundException(
        'Amendment not found',
      );
    }

    await this.assertParticipant(
      userId,
      role,
      amendment.contractId,
    );

    if (
      amendment.status !==
      ContractAmendmentStatus.PENDING
    ) {
      throw new BadRequestException(
        'Only pending amendments can be acknowledged',
      );
    }

    const now =
      new Date();

    const updated =
      await this.prisma.contractAmendment.update({
        where: {
          id:
            amendment.id,
        },
        data:
          role === Role.CLIENT
            ? {
                clientAcknowledgedAt:
                  now,
              }
            : {
                caretakerAcknowledgedAt:
                  now,
              },
      });

    return {
      success: true,
      data:
        updated,
    };
  }

  async approve(
    staffUserId: string,
    staffRole: Role,
    amendmentId: string,
  ) {
    this.assertStaff(
      staffRole,
    );

    const amendment =
      await this.prisma.contractAmendment.findUnique({
        where: {
          id:
            amendmentId,
        },
        include: {
          contract: {
            include: {
              scheduleDays: {
                where: {
                  active:
                    true,
                },
              },
            },
          },
        },
      });

    if (!amendment) {
      throw new NotFoundException(
        'Amendment not found',
      );
    }

    if (
      amendment.status !==
      ContractAmendmentStatus.PENDING
    ) {
      throw new BadRequestException(
        'Only pending amendments can be approved',
      );
    }

    if (
      !amendment.clientAcknowledgedAt ||
      !amendment.caretakerAcknowledgedAt
    ) {
      throw new BadRequestException(
        'Client and primary caretaker must both acknowledge the amendment first',
      );
    }

    const effectiveFrom =
      amendment.effectiveFrom ??
      new Date();

    await this.prisma.$transaction(
      async (tx) => {
        switch (
          amendment.type
        ) {
          case ContractAmendmentType.DAYS:
          case ContractAmendmentType.HOURS: {
            const proposed =
              this.parseDays(
                amendment.proposedValues,
              );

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
                proposed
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

            const first =
              proposed[0];

            if (
              proposed.every(
                (
                  day,
                ) =>
                  day.durationMinutes ===
                  first.durationMinutes,
              )
            ) {
              await tx.contract.update({
                where: {
                  id:
                    amendment.contractId,
                },
                data: {
                  dailyDurationMinutes:
                    first.durationMinutes,
                },
              });
            }

            break;
          }

          case ContractAmendmentType.LOCATION: {
            const serviceLocationId =
              this.stringValue(
                amendment.proposedValues,
                'serviceLocationId',
              );

            await tx.contract.update({
              where: {
                id:
                  amendment.contractId,
              },
              data: {
                serviceLocationId,
              },
            });
            break;
          }

          case ContractAmendmentType.PRIMARY_CARETAKER: {
            const caretakerId =
              this.stringValue(
                amendment.proposedValues,
                'caretakerId',
              );

            await tx.contract.update({
              where: {
                id:
                  amendment.contractId,
              },
              data: {
                primaryCaretakerId:
                  caretakerId,
                caretakerAcceptedAt:
                  null,
              },
            });

            await tx.contractSession.updateMany({
              where: {
                contractId:
                  amendment.contractId,
                serviceDate: {
                  gte:
                    effectiveFrom,
                },
                booking:
                  null,
              },
              data: {
                assignedCaretakerId:
                  caretakerId,
                isReliefCaretaker:
                  false,
                reliefApprovedAt:
                  null,
              },
            });
            break;
          }

          case ContractAmendmentType.OTHER:
            break;
        }

        if (
          amendment.type ===
            ContractAmendmentType.DAYS ||
          amendment.type ===
            ContractAmendmentType.HOURS ||
          amendment.type ===
            ContractAmendmentType.LOCATION
        ) {
          await tx.contractSession.deleteMany({
            where: {
              contractId:
                amendment.contractId,
              serviceDate: {
                gte:
                  effectiveFrom,
              },
              booking:
                null,
              status: {
                notIn: [
                  ContractSessionStatus.COMPLETED,
                  ContractSessionStatus.CANCELLED_BY_CLIENT,
                  ContractSessionStatus.SERVICE_FAILURE,
                ],
              },
            },
          });
        }

        await tx.contractAmendment.update({
          where: {
            id:
              amendment.id,
          },
          data: {
            status:
              ContractAmendmentStatus.ACCEPTED,
            approvedByStaffId:
              staffUserId,
            approvedAt:
              new Date(),
          },
        });
      },
    );

    if (
      amendment.type ===
        ContractAmendmentType.DAYS ||
      amendment.type ===
        ContractAmendmentType.HOURS ||
      amendment.type ===
        ContractAmendmentType.LOCATION
    ) {
      await this.contracts.generateRollingSessions(
        amendment.contractId,
      );
    }

    return {
      success: true,
      message:
        'Contract amendment approved and applied to future unmaterialized service dates.',
    };
  }

  async reject(
    staffRole: Role,
    amendmentId: string,
    dto: RejectContractAmendmentDto,
  ) {
    this.assertStaff(
      staffRole,
    );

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
          rejectedAt:
            new Date(),
          rejectionReason:
            dto.reason.trim(),
        },
      });

    if (
      result.count === 0
    ) {
      throw new BadRequestException(
        'Pending amendment not found',
      );
    }

    return {
      success: true,
    };
  }

  async list(
    userId: string,
    role: Role,
    contractId: string,
  ) {
    await this.assertParticipant(
      userId,
      role,
      contractId,
    );

    return {
      success: true,
      data:
        await this.prisma.contractAmendment.findMany({
          where: {
            contractId,
          },
          orderBy: {
            createdAt:
              'desc',
          },
        }),
    };
  }

  private async currentValues(
    contractId: string,
    type: ContractAmendmentType,
  ): Promise<Prisma.InputJsonValue> {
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

    switch (type) {
      case ContractAmendmentType.DAYS:
      case ContractAmendmentType.HOURS:
        return {
          scheduleDays:
            contract.scheduleDays.map(
              (
                row,
              ) => ({
                dayOfWeek:
                  row.dayOfWeek,
                startTime:
                  row.startTime,
                durationMinutes:
                  row.durationMinutes,
              }),
            ),
        };

      case ContractAmendmentType.LOCATION:
        return {
          serviceLocationId:
            contract.serviceLocationId,
        };

      case ContractAmendmentType.PRIMARY_CARETAKER:
        return {
          caretakerId:
            contract.primaryCaretakerId ??
            '',
        };

      default:
        return {};
    }
  }

  private async validateProposedValues(
    contract: any,
    type: ContractAmendmentType,
    values: Record<string, unknown>,
  ) {
    switch (type) {
      case ContractAmendmentType.DAYS:
      case ContractAmendmentType.HOURS: {
        const days =
          this.parseDays(
            values,
          );

        const expected =
          contract.frequency ===
          'THREE_DAYS_WEEK'
            ? 3
            : 5;

        if (
          days.length !==
          expected
        ) {
          throw new BadRequestException(
            `Contract requires exactly ${expected} recurring service days`,
          );
        }

        const unique =
          new Set(
            days.map(
              (
                row,
              ) =>
                row.dayOfWeek,
            ),
          );

        if (
          unique.size !==
          days.length
        ) {
          throw new BadRequestException(
            'Recurring weekdays must be unique',
          );
        }

        for (
          const day of
            days
        ) {
          if (
            day.durationMinutes <
            240
          ) {
            throw new BadRequestException(
              'Contract service days must remain at least 4 hours',
            );
          }

          if (
            !/^([01]\d|2[0-3]):([0-5]\d)$/.test(
              day.startTime,
            )
          ) {
            throw new BadRequestException(
              'startTime must use HH:mm format',
            );
          }
        }

        break;
      }

      case ContractAmendmentType.LOCATION: {
        const id =
          this.stringValue(
            values,
            'serviceLocationId',
          );

        const location =
          await this.prisma.serviceLocation.findFirst({
            where: {
              id,
              ownerId:
                contract.clientId,
            },
            select: {
              id: true,
            },
          });

        if (!location) {
          throw new BadRequestException(
            'Proposed service location is not owned by the client',
          );
        }
        break;
      }

      case ContractAmendmentType.PRIMARY_CARETAKER: {
        const id =
          this.stringValue(
            values,
            'caretakerId',
          );

        const caretaker =
          await this.prisma.caretakerProfile.findFirst({
            where: {
              id,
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
                    contract.serviceType,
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
            'Proposed primary caretaker is not eligible for this contract service',
          );
        }
        break;
      }

      case ContractAmendmentType.OTHER:
        break;
    }
  }

  private parseDays(
    values: any,
  ): ProposedDay[] {
    const days =
      Array.isArray(
        values,
      )
        ? values
        : values?.scheduleDays;

    if (
      !Array.isArray(
        days,
      ) ||
      days.length ===
        0
    ) {
      throw new BadRequestException(
        'proposedValues.scheduleDays is required',
      );
    }

    return days.map(
      (
        row,
      ) => ({
        dayOfWeek:
          row.dayOfWeek as DayOfWeek,
        startTime:
          String(
            row.startTime,
          ),
        durationMinutes:
          Number(
            row.durationMinutes,
          ),
      }),
    );
  }

  private stringValue(
    values: any,
    key: string,
  ) {
    const value =
      values?.[
        key
      ];

    if (
      typeof value !==
        'string' ||
      !value.trim()
    ) {
      throw new BadRequestException(
        `proposedValues.${key} is required`,
      );
    }

    return value.trim();
  }

  private async assertParticipant(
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
        throw new ForbiddenException();
      }
      return contract;
    }

    if (
      role ===
      Role.CARETAKER
    ) {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            userId,
          },
          select: {
            id: true,
          },
        });

      if (
        !caretaker ||
        caretaker.id !==
          contract.primaryCaretakerId
      ) {
        throw new ForbiddenException();
      }

      return contract;
    }

    throw new ForbiddenException();
  }

  private assertStaff(
    role: Role,
  ) {
    if (
      role !==
        Role.MANAGER &&
      role !==
        Role.ADMIN
    ) {
      throw new ForbiddenException(
        'Staff permission required',
      );
    }
  }
}
