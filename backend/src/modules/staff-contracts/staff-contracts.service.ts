import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  CaretakerStatus,
  CompensationStatus,
  ContractAmendmentStatus,
  ContractSessionStatus,
  ContractStatus,
  Prisma,
  UserStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  AssignReliefDto,
} from './dto/assign-relief.dto';
import {
  DecideAmendmentDto,
} from './dto/decide-amendment.dto';
import {
  DecideCompensationDto,
} from './dto/decide-compensation.dto';
import {
  StaffContractReasonDto,
} from './dto/staff-contract-reason.dto';

type Metadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class StaffContractsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async detail(contractId: string) {
    const contract =
      await this.prisma.contract.findUnique({
        where: {
          id: contractId,
        },
        include: {
          client: true,
          primaryCaretaker: {
            include: {
              user: true,
              services: true,
            },
          },
          serviceLocation: true,
          pricingSnapshot: {
            include: {
              adjustments: true,
            },
          },
          scheduleDays: true,
          sessions: {
            orderBy: {
              serviceDate: 'asc',
            },
            include: {
              assignedCaretaker: {
                include: {
                  user: true,
                },
              },
              booking: true,
              compensations: true,
            },
          },
          amendments: {
            orderBy: {
              createdAt: 'desc',
            },
          },
          billingPeriods: {
            orderBy: {
              periodNumber: 'asc',
            },
            include: {
              physicalPayments: true,
              commissionObligations: true,
            },
          },
          compensations: {
            orderBy: {
              createdAt: 'desc',
            },
          },
        },
      });

    if (!contract) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    return {
      success: true,
      data: contract,
    };
  }

  async cancelContract(
    staffUserId: string,
    contractId: string,
    dto: StaffContractReasonDto,
    metadata: Metadata,
  ) {
    const current =
      await this.prisma.contract.findUnique({
        where: {
          id: contractId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      current.status === ContractStatus.COMPLETED ||
      current.status === ContractStatus.CANCELLED ||
      current.status === ContractStatus.TERMINATED
    ) {
      throw new BadRequestException(
        `Contract cannot be cancelled from ${current.status}`,
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(async (tx) => {
        const row =
          await tx.contract.update({
            where: {
              id: contractId,
            },
            data: {
              status: ContractStatus.CANCELLED,
              cancelledAt: now,
              cancellationReason: dto.reason,
            },
          });

        await tx.contractSession.updateMany({
          where: {
            contractId,
            serviceDate: {
              gte: now,
            },
            status: {
              in: [
                ContractSessionStatus.SCHEDULED,
                ContractSessionStatus.CLIENT_CONFIRMED,
                ContractSessionStatus.TIME_CHANGE_REQUESTED,
                ContractSessionStatus.RELIEF_REQUESTED,
                ContractSessionStatus.RELIEF_MATCHING,
                ContractSessionStatus.CONFIRMED,
              ],
            },
          },
          data: {
            status:
              ContractSessionStatus.CANCELLED_BY_CLIENT,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            action:
              'CONTRACT_CANCELLED_BY_STAFF',
            entityType: 'Contract',
            entityId: contractId,
            reason: dto.reason,
            ipAddress: metadata.ipAddress,
            userAgent: metadata.userAgent,
            beforeValues: {
              status: current.status,
            } as Prisma.InputJsonValue,
            afterValues: {
              status: row.status,
              cancelledAt:
                row.cancelledAt?.toISOString(),
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

    return {
      success: true,
      data: updated,
    };
  }

  async terminateContract(
    staffUserId: string,
    contractId: string,
    dto: StaffContractReasonDto,
    metadata: Metadata,
  ) {
    const current =
      await this.prisma.contract.findUnique({
        where: {
          id: contractId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Contract not found',
      );
    }

    if (
      current.status !== ContractStatus.ACTIVE &&
      current.status !== ContractStatus.PAUSED
    ) {
      throw new BadRequestException(
        'Only active or paused contracts may be terminated',
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(async (tx) => {
        const row =
          await tx.contract.update({
            where: {
              id: contractId,
            },
            data: {
              status:
                ContractStatus.TERMINATED,
              terminatedAt: now,
              terminationReason:
                dto.reason,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            action:
              'CONTRACT_TERMINATED_BY_STAFF',
            entityType: 'Contract',
            entityId: contractId,
            reason: dto.reason,
            ipAddress: metadata.ipAddress,
            userAgent: metadata.userAgent,
            beforeValues: {
              status: current.status,
            } as Prisma.InputJsonValue,
            afterValues: {
              status: row.status,
              terminatedAt:
                row.terminatedAt?.toISOString(),
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

    return {
      success: true,
      data: updated,
    };
  }

  async decideAmendment(
    staffUserId: string,
    amendmentId: string,
    dto: DecideAmendmentDto,
    metadata: Metadata,
  ) {
    if (
      dto.status !==
        ContractAmendmentStatus.ACCEPTED &&
      dto.status !==
        ContractAmendmentStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Staff decision must be ACCEPTED or REJECTED',
      );
    }

    const current =
      await this.prisma.contractAmendment.findUnique({
        where: {
          id: amendmentId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Contract amendment not found',
      );
    }

    if (
      current.status !==
      ContractAmendmentStatus.PENDING
    ) {
      throw new BadRequestException(
        'Only pending amendments may be decided',
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(async (tx) => {
        const row =
          await tx.contractAmendment.update({
            where: {
              id: amendmentId,
            },
            data:
              dto.status ===
              ContractAmendmentStatus.ACCEPTED
                ? {
                    status:
                      ContractAmendmentStatus.ACCEPTED,
                    approvedByStaffId:
                      staffUserId,
                    approvedAt: now,
                  }
                : {
                    status:
                      ContractAmendmentStatus.REJECTED,
                    rejectedAt: now,
                    rejectionReason:
                      dto.reason ??
                      'Rejected by staff',
                  },
          });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            action:
              dto.status ===
              ContractAmendmentStatus.ACCEPTED
                ? 'CONTRACT_AMENDMENT_APPROVED'
                : 'CONTRACT_AMENDMENT_REJECTED',
            entityType:
              'ContractAmendment',
            entityId: amendmentId,
            reason: dto.reason,
            ipAddress: metadata.ipAddress,
            userAgent: metadata.userAgent,
            beforeValues: {
              status: current.status,
            } as Prisma.InputJsonValue,
            afterValues: {
              status: row.status,
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

    return {
      success: true,
      data: updated,
    };
  }

  async decideCompensation(
    staffUserId: string,
    compensationId: string,
    dto: DecideCompensationDto,
    metadata: Metadata,
  ) {
    if (
      dto.status !==
        CompensationStatus.APPROVED &&
      dto.status !==
        CompensationStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Staff decision must be APPROVED or REJECTED',
      );
    }

    const current =
      await this.prisma.contractCompensation.findUnique({
        where: {
          id: compensationId,
        },
      });

    if (!current) {
      throw new NotFoundException(
        'Contract compensation not found',
      );
    }

    if (
      current.status !==
      CompensationStatus.REQUESTED
    ) {
      throw new BadRequestException(
        'Only requested compensation may be decided',
      );
    }

    if (
      dto.approvedAmount !== undefined &&
      current.requestedAmount !== null &&
      dto.approvedAmount >
        current.requestedAmount
    ) {
      throw new BadRequestException(
        'Approved amount cannot exceed requested amount',
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(async (tx) => {
        const row =
          await tx.contractCompensation.update({
            where: {
              id: compensationId,
            },
            data:
              dto.status ===
              CompensationStatus.APPROVED
                ? {
                    status:
                      CompensationStatus.APPROVED,
                    approvedById:
                      staffUserId,
                    approvedAt: now,
                    approvedAmount:
                      dto.approvedAmount ??
                      current.requestedAmount,
                    reason:
                      dto.reason ??
                      current.reason,
                  }
                : {
                    status:
                      CompensationStatus.REJECTED,
                    approvedById:
                      staffUserId,
                    approvedAt: now,
                    reason:
                      dto.reason ??
                      current.reason,
                  },
          });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            action:
              dto.status ===
              CompensationStatus.APPROVED
                ? 'CONTRACT_COMPENSATION_APPROVED'
                : 'CONTRACT_COMPENSATION_REJECTED',
            entityType:
              'ContractCompensation',
            entityId: compensationId,
            reason: dto.reason,
            ipAddress: metadata.ipAddress,
            userAgent: metadata.userAgent,
            beforeValues: {
              status: current.status,
              requestedAmount:
                current.requestedAmount,
            } as Prisma.InputJsonValue,
            afterValues: {
              status: row.status,
              approvedAmount:
                row.approvedAmount,
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

    return {
      success: true,
      data: updated,
    };
  }

  async assignRelief(
    staffUserId: string,
    contractSessionId: string,
    dto: AssignReliefDto,
    metadata: Metadata,
  ) {
    const session =
      await this.prisma.contractSession.findUnique({
        where: {
          id: contractSessionId,
        },
        include: {
          contract: true,
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Contract session not found',
      );
    }

    if (
      session.status !==
        ContractSessionStatus.RELIEF_REQUESTED &&
      session.status !==
        ContractSessionStatus.RELIEF_MATCHING &&
      session.status !==
        ContractSessionStatus.SCHEDULED
    ) {
      throw new BadRequestException(
        `Relief cannot be assigned from ${session.status}`,
      );
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id: dto.caretakerId,
        },
        include: {
          user: true,
          services: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Relief caretaker not found',
      );
    }

    if (
      caretaker.user.status !== UserStatus.ACTIVE ||
      caretaker.operationalStatus !==
        CaretakerStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Relief caretaker is not active',
      );
    }

    const approvedService =
      caretaker.services.some(
        (service) =>
          service.serviceType ===
            session.contract.serviceType &&
          service.active,
      );

    if (!approvedService) {
      throw new BadRequestException(
        'Relief caretaker is not approved for this service',
      );
    }

    const overlappingContractSession =
      await this.prisma.contractSession.findFirst({
        where: {
          id: {
            not: session.id,
          },
          assignedCaretakerId:
            caretaker.id,
          status: {
            in: [
              ContractSessionStatus.SCHEDULED,
              ContractSessionStatus.CLIENT_CONFIRMED,
              ContractSessionStatus.CONFIRMED,
            ],
          },
          scheduledStartAt: {
            lt: session.scheduledEndAt,
          },
          scheduledEndAt: {
            gt: session.scheduledStartAt,
          },
        },
      });

    if (overlappingContractSession) {
      throw new BadRequestException(
        'Caretaker has an overlapping contract session',
      );
    }

    const overlappingAssignment =
      await this.prisma.caretakerAssignment.findFirst({
        where: {
          caretakerId:
            caretaker.id,
          status:
            AssignmentStatus.ACTIVE,
          scheduledStartAt: {
            lt: session.scheduledEndAt,
          },
          scheduledEndAt: {
            gt: session.scheduledStartAt,
          },
        },
      });

    if (overlappingAssignment) {
      throw new BadRequestException(
        'Caretaker has an overlapping booking assignment',
      );
    }

    const now = new Date();

    const updated =
      await this.prisma.$transaction(async (tx) => {
        const row =
          await tx.contractSession.update({
            where: {
              id: contractSessionId,
            },
            data: {
              assignedCaretakerId:
                caretaker.id,
              isReliefCaretaker: true,
              reliefApprovedAt: now,
              status:
                ContractSessionStatus.CONFIRMED,
            },
          });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            action:
              'CONTRACT_RELIEF_CARETAKER_ASSIGNED',
            entityType:
              'ContractSession',
            entityId:
              contractSessionId,
            reason: dto.reason,
            ipAddress: metadata.ipAddress,
            userAgent: metadata.userAgent,
            beforeValues: {
              assignedCaretakerId:
                session.assignedCaretakerId,
              status: session.status,
            } as Prisma.InputJsonValue,
            afterValues: {
              assignedCaretakerId:
                row.assignedCaretakerId,
              status: row.status,
              isReliefCaretaker:
                row.isReliefCaretaker,
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

    return {
      success: true,
      data: updated,
    };
  }
}
