import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CompensationStatus,
  ContractCompensationType,
  ContractFailureReason,
  ContractSessionStatus,
  LedgerDirection,
  LedgerEntryType,
  Role,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  ApproveContractCompensationDto,
} from './dto/approve-contract-compensation.dto';
import {
  RequestContractCompensationDto,
} from './dto/request-contract-compensation.dto';

@Injectable()
export class ContractCompensationService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async request(
    userId: string,
    role: Role,
    contractId: string,
    dto: RequestContractCompensationDto,
  ) {
    const contract =
      await this.assertParticipant(
        userId,
        role,
        contractId,
      );

    const session =
      await this.prisma.contractSession.findFirst({
        where: {
          id:
            dto.contractSessionId,
          contractId,
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Contract service date not found',
      );
    }

    const serviceFailureReasons:
      ContractFailureReason[] = [
        ContractFailureReason.CT_UNAVAILABLE_NO_RELIEF,
        ContractFailureReason.CARETAKE_SERVICE_FAILURE,
        ContractFailureReason.CT_NO_SHOW,
      ];

    if (
      !serviceFailureReasons.includes(
        dto.failureReason,
      )
    ) {
      throw new BadRequestException(
        'Compensation is available only for a Caretake/CT service failure',
      );
    }

    const duplicate =
      await this.prisma.contractCompensation.findFirst({
        where: {
          contractSessionId:
            session.id,
          status: {
            in: [
              CompensationStatus.REQUESTED,
              CompensationStatus.APPROVED,
              CompensationStatus.APPLIED,
              CompensationStatus.PAID,
            ],
          },
        },
        select: {
          id: true,
        },
      });

    if (duplicate) {
      throw new BadRequestException(
        'This service date already has an active compensation case',
      );
    }

    if (
      dto.type !==
        ContractCompensationType.REPLACEMENT_SESSION &&
      !dto.requestedAmount
    ) {
      throw new BadRequestException(
        'requestedAmount is required for credit or refund compensation',
      );
    }

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          await tx.contractSession.update({
            where: {
              id:
                session.id,
            },
            data: {
              status:
                ContractSessionStatus.SERVICE_FAILURE,
              failureReason:
                dto.failureReason,
            },
          });

          return tx.contractCompensation.create({
            data: {
              contractId:
                contract.id,
              contractSessionId:
                session.id,
              failureReason:
                dto.failureReason,
              type:
                dto.type,
              requestedAmount:
                dto.requestedAmount,
              requestedById:
                userId,
              reason:
                dto.reason?.trim(),
            },
          });
        },
      );

    return {
      success: true,
      message:
        'Compensation request created for staff review',
      data:
        result,
    };
  }

  async approve(
    staffUserId: string,
    staffRole: Role,
    compensationId: string,
    dto: ApproveContractCompensationDto,
  ) {
    this.assertStaff(
      staffRole,
    );

    const item =
      await this.prisma.contractCompensation.findUnique({
        where: {
          id:
            compensationId,
        },
        include: {
          contract:
            true,
          contractSession:
            true,
        },
      });

    if (!item) {
      throw new NotFoundException(
        'Compensation request not found',
      );
    }

    if (
      item.status !==
      CompensationStatus.REQUESTED
    ) {
      throw new BadRequestException(
        'Only requested compensation can be approved',
      );
    }

    if (
      item.type ===
        ContractCompensationType.REPLACEMENT_SESSION
    ) {
      if (
        !dto.replacementDate
      ) {
        throw new BadRequestException(
          'replacementDate is required',
        );
      }

      const replacementDate =
        new Date(
          dto.replacementDate,
        );

      if (
        Number.isNaN(
          replacementDate.getTime(),
        ) ||
        replacementDate <=
          new Date()
      ) {
        throw new BadRequestException(
          'Replacement date must be in the future',
        );
      }

      const duration =
        item.contractSession
          ? item.contractSession.scheduledEndAt.getTime() -
            item.contractSession.scheduledStartAt.getTime()
          : item.contract.dailyDurationMinutes *
            60 *
            1000;

      await this.prisma.$transaction(
        async (tx) => {
          const existing =
            await tx.contractSession.findFirst({
              where: {
                contractId:
                  item.contractId,
                serviceDate:
                  this.startOfUtcDay(
                    replacementDate,
                  ),
              },
              select: {
                id: true,
              },
            });

          if (existing) {
            throw new BadRequestException(
              'The replacement date already exists on this contract calendar',
            );
          }

          const replacement =
            await tx.contractSession.create({
              data: {
                contractId:
                  item.contractId,
                serviceDate:
                  this.startOfUtcDay(
                    replacementDate,
                  ),
                scheduledStartAt:
                  replacementDate,
                scheduledEndAt:
                  new Date(
                    replacementDate.getTime() +
                      duration,
                  ),
                assignedCaretakerId:
                  item.contract.primaryCaretakerId,
                status:
                  ContractSessionStatus.SCHEDULED,
              },
            });

          await tx.contractCompensation.update({
            where: {
              id:
                item.id,
            },
            data: {
              status:
                CompensationStatus.APPLIED,
              replacementDate,
              approvedById:
                staffUserId,
              approvedAt:
                new Date(),
              appliedAt:
                new Date(),
            },
          });

          await tx.ledgerEntry.create({
            data: {
              entryType:
                LedgerEntryType.COMPENSATION,
              direction:
                LedgerDirection.CREDIT,
              currency:
                'UGX',
              amount:
                0,
              userId:
                item.contract.clientId,
              contractId:
                item.contractId,
              description:
                'Replacement contract session compensation',
              metadata: {
                compensationId:
                  item.id,
                replacementContractSessionId:
                  replacement.id,
              },
            },
          });
        },
      );

      return {
        success: true,
        message:
          'Replacement session approved and added to the contract calendar',
      };
    }

    const approvedAmount =
      dto.approvedAmount ??
      item.requestedAmount;

    if (
      !approvedAmount ||
      approvedAmount <=
        0
    ) {
      throw new BadRequestException(
        'approvedAmount is required',
      );
    }

    if (
      item.type ===
        ContractCompensationType.CONTRACT_CREDIT
    ) {
      await this.applyContractCredit(
        item,
        staffUserId,
        approvedAmount,
      );

      return {
        success: true,
        message:
          'Contract credit approved and applied to the next unsettled billing period',
      };
    }

    await this.prisma.contractCompensation.update({
      where: {
        id:
          item.id,
      },
      data: {
        approvedAmount,
        approvedById:
          staffUserId,
        approvedAt:
          new Date(),
        status:
          CompensationStatus.APPROVED,
      },
    });

    return {
      success: true,
      message:
        'Cash refund approved. Admin must mark it paid after the actual refund is completed.',
    };
  }

  async markRefundPaid(
    staffUserId: string,
    staffRole: Role,
    compensationId: string,
  ) {
    if (
      staffRole !==
      Role.ADMIN
    ) {
      throw new ForbiddenException(
        'Admin approval is required to mark a cash refund as paid',
      );
    }

    const item =
      await this.prisma.contractCompensation.findUnique({
        where: {
          id:
            compensationId,
        },
        include: {
          contract:
            true,
        },
      });

    if (
      !item ||
      item.type !==
        ContractCompensationType.CASH_REFUND ||
      item.status !==
        CompensationStatus.APPROVED ||
      !item.approvedAmount
    ) {
      throw new BadRequestException(
        'Approved cash refund not found',
      );
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.contractCompensation.update({
          where: {
            id:
              item.id,
          },
          data: {
            status:
              CompensationStatus.PAID,
            appliedAt:
              new Date(),
          },
        });

        await tx.ledgerEntry.create({
          data: {
            entryType:
              LedgerEntryType.REFUND,
            direction:
              LedgerDirection.DEBIT,
            currency:
              'UGX',
            amount:
              item.approvedAmount!,
            userId:
              item.contract.clientId,
            contractId:
              item.contractId,
            description:
              'Contract service-failure cash refund paid',
            metadata: {
              compensationId:
                item.id,
              markedPaidBy:
                staffUserId,
            },
          },
        });
      },
    );

    return {
      success: true,
    };
  }

  async listForContract(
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
        await this.prisma.contractCompensation.findMany({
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

  private async applyContractCredit(
    item: any,
    staffUserId: string,
    approvedAmount: number,
  ) {
    await this.prisma.$transaction(
      async (tx) => {
        const period =
          await tx.contractBillingPeriod.findFirst({
            where: {
              contractId:
                item.contractId,
              outstandingAmount: {
                gt: 0,
              },
            },
            orderBy: {
              periodNumber:
                'asc',
            },
          });

        if (!period) {
          throw new BadRequestException(
            'No unsettled billing period is available for this credit',
          );
        }

        const applicable =
          Math.min(
            approvedAmount,
            period.outstandingAmount,
          );

        const newCredit =
          period.creditAmount +
          applicable;

        const newAmountDue =
          Math.max(
            0,
            period.baseAmount -
              newCredit,
          );

        const newOutstanding =
          Math.max(
            0,
            newAmountDue -
              period.amountConfirmedReceived,
          );

        await tx.contractBillingPeriod.update({
          where: {
            id:
              period.id,
          },
          data: {
            creditAmount:
              newCredit,
            amountDue:
              newAmountDue,
            outstandingAmount:
              newOutstanding,
          },
        });

        await tx.contractCompensation.update({
          where: {
            id:
              item.id,
          },
          data: {
            approvedAmount:
              applicable,
            approvedById:
              staffUserId,
            approvedAt:
              new Date(),
            appliedAt:
              new Date(),
            status:
              CompensationStatus.APPLIED,
          },
        });

        await tx.ledgerEntry.create({
          data: {
            entryType:
              LedgerEntryType.CONTRACT_CREDIT,
            direction:
              LedgerDirection.CREDIT,
            currency:
              'UGX',
            amount:
              applicable,
            userId:
              item.contract.clientId,
            contractId:
              item.contractId,
            description:
              'Contract service-failure credit applied',
            metadata: {
              compensationId:
                item.id,
              contractBillingPeriodId:
                period.id,
            },
          },
        });
      },
    );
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

  private startOfUtcDay(
    date: Date,
  ) {
    return new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
      ),
    );
  }
}
