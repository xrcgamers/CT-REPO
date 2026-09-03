import {
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  ContractSessionStatus,
  ContractStatus,
  NotificationType,
  Role,
  SessionStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  NotificationService,
} from '../communications/notification.service';
import {
  ContractOperationsService,
} from './contract-operations.service';
import {
  ContractService,
} from './contract.service';
import {
  CONTRACT_MATERIALIZE_HOURS_AHEAD,
} from './contract-automation.constants';

@Injectable()
export class ContractAutomationService {
  private readonly logger =
    new Logger(
      ContractAutomationService.name,
    );

  constructor(
    private readonly prisma:
      PrismaService,
    private readonly contracts:
      ContractService,
    private readonly operations:
      ContractOperationsService,
    private readonly notifications:
      NotificationService,
  ) {}

  async runMaintenance() {
    const startedAt =
      new Date();

    const rolling =
      await this.fillRollingWindows();

    const reconciled =
      await this.reconcileCompletedDates();

    const materialized =
      await this.materializeUpcomingDates();

    const reminders =
      await this.send24HourReminders();

    const completedContracts =
      await this.completeEndedContracts();

    return {
      success: true,
      startedAt,
      finishedAt:
        new Date(),
      rolling,
      reconciled,
      materialized,
      reminders,
      completedContracts,
    };
  }

  private async fillRollingWindows() {
    const active =
      await this.prisma.contract.findMany({
        where: {
          status:
            ContractStatus.ACTIVE,
        },
        select: {
          id: true,
        },
        take: 500,
      });

    let processed =
      0;
    let failed =
      0;

    for (
      const contract of
        active
    ) {
      try {
        await this.contracts.generateRollingSessions(
          contract.id,
        );

        processed += 1;
      } catch (
        error
      ) {
        failed += 1;

        this.logger.warn(
          `Rolling generation failed for contract ${contract.id}: ${this.message(error)}`,
        );
      }
    }

    return {
      scanned:
        active.length,
      processed,
      failed,
    };
  }

  private async materializeUpcomingDates() {
    const now =
      new Date();

    const horizon =
      new Date(
        now.getTime() +
          CONTRACT_MATERIALIZE_HOURS_AHEAD *
            60 *
            60 *
            1000,
      );

    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          contract: {
            status:
              ContractStatus.ACTIVE,
          },
          scheduledStartAt: {
            gt: now,
            lte:
              horizon,
          },
          booking: null,
          assignedCaretakerId: {
            not: null,
          },
          status: {
            in: [
              ContractSessionStatus.SCHEDULED,
              ContractSessionStatus.CLIENT_CONFIRMED,
              ContractSessionStatus.CONFIRMED,
            ],
          },
          OR: [
            {
              isReliefCaretaker:
                false,
            },
            {
              isReliefCaretaker:
                true,
              reliefApprovedAt: {
                not: null,
              },
            },
          ],
        },
        include: {
          contract: {
            select: {
              id: true,
              clientId: true,
            },
          },
        },
        orderBy: {
          scheduledStartAt:
            'asc',
        },
        take: 250,
      });

    let created =
      0;
    let idempotent =
      0;
    let failed =
      0;

    for (
      const row of
        rows
    ) {
      try {
        const result =
          await this.operations.materializeContractSession(
            row.contract.clientId,
            Role.CLIENT,
            row.contract.id,
            row.id,
          );

        if (
          result.idempotent
        ) {
          idempotent +=
            1;
        } else {
          created += 1;
        }
      } catch (
        error
      ) {
        failed += 1;

        this.logger.warn(
          `Materialization failed for contract session ${row.id}: ${this.message(error)}`,
        );
      }
    }

    return {
      scanned:
        rows.length,
      created,
      idempotent,
      failed,
    };
  }

  private async send24HourReminders() {
    const now =
      new Date();

    const cutoff =
      new Date(
        now.getTime() +
          24 *
            60 *
            60 *
            1000,
      );

    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          contract: {
            status:
              ContractStatus.ACTIVE,
          },
          scheduledStartAt: {
            gt: now,
            lte:
              cutoff,
          },
          reminder24hSentAt:
            null,
          status: {
            in: [
              ContractSessionStatus.SCHEDULED,
              ContractSessionStatus.CLIENT_CONFIRMED,
              ContractSessionStatus.CONFIRMED,
            ],
          },
          assignedCaretakerId: {
            not: null,
          },
        },
        include: {
          contract: {
            select: {
              id: true,
              publicCode: true,
              clientId: true,
              serviceType: true,
            },
          },
          assignedCaretaker: {
            select: {
              userId: true,
              publicCode: true,
            },
          },
        },
        orderBy: {
          scheduledStartAt:
            'asc',
        },
        take: 250,
      });

    let sent =
      0;
    let failed =
      0;

    for (
      const row of
        rows
    ) {
      if (
        !row.assignedCaretaker
      ) {
        continue;
      }

      try {
        const clientNeedsAction =
          !row.clientConfirmedComingAt;

        await this.notifications.create({
          userId:
            row.contract.clientId,
          type:
            NotificationType.CONTRACT_SESSION_REMINDER,
          title:
            'Contract session tomorrow',
          body:
            clientNeedsAction
              ? 'Please confirm you are expecting your Caretake service or choose another date action.'
              : 'Your contract service date is coming up within 24 hours.',
          referenceType:
            'CONTRACT_SESSION',
          referenceId:
            row.id,
          actionRequired:
            clientNeedsAction,
          data: {
            contractId:
              row.contract.id,
            contractCode:
              row.contract.publicCode,
            contractSessionId:
              row.id,
            scheduledStartAt:
              row.scheduledStartAt.toISOString(),
            serviceType:
              row.contract.serviceType,
          },
        });

        await this.notifications.create({
          userId:
            row.assignedCaretaker.userId,
          type:
            NotificationType.CONTRACT_SESSION_REMINDER,
          title:
            'Contract assignment tomorrow',
          body:
            'You have a contract care assignment coming up within 24 hours.',
          referenceType:
            'CONTRACT_SESSION',
          referenceId:
            row.id,
          actionRequired:
            false,
          data: {
            contractId:
              row.contract.id,
            contractCode:
              row.contract.publicCode,
            contractSessionId:
              row.id,
            scheduledStartAt:
              row.scheduledStartAt.toISOString(),
            serviceType:
              row.contract.serviceType,
          },
        });

        await this.prisma.contractSession.updateMany({
          where: {
            id:
              row.id,
            reminder24hSentAt:
              null,
          },
          data: {
            reminder24hSentAt:
              new Date(),
          },
        });

        sent += 1;
      } catch (
        error
      ) {
        failed += 1;

        this.logger.warn(
          `24h reminder failed for contract session ${row.id}: ${this.message(error)}`,
        );
      }
    }

    return {
      scanned:
        rows.length,
      sent,
      failed,
    };
  }

  private async reconcileCompletedDates() {
    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          status: {
            notIn: [
              ContractSessionStatus.COMPLETED,
              ContractSessionStatus.CANCELLED_BY_CLIENT,
              ContractSessionStatus.SERVICE_FAILURE,
            ],
          },
          booking: {
            is: {
              session: {
                is: {
                  status: {
                    in: [
                      SessionStatus.COMPLETED,
                      SessionStatus.COMPLETED_AUTO,
                    ],
                  },
                },
              },
            },
          },
        },
        select: {
          id: true,
        },
        take: 250,
      });

    if (
      rows.length === 0
    ) {
      return {
        reconciled: 0,
      };
    }

    const result =
      await this.prisma.contractSession.updateMany({
        where: {
          id: {
            in:
              rows.map(
                (row) =>
                  row.id,
              ),
          },
        },
        data: {
          status:
            ContractSessionStatus.COMPLETED,
        },
      });

    return {
      reconciled:
        result.count,
    };
  }

  private async completeEndedContracts() {
    const now =
      new Date();

    const contracts =
      await this.prisma.contract.findMany({
        where: {
          status:
            ContractStatus.ACTIVE,
          endDate: {
            lt: now,
          },
        },
        select: {
          id: true,
        },
        take: 250,
      });

    let completed =
      0;

    for (
      const contract of
        contracts
    ) {
      const openDates =
        await this.prisma.contractSession.count({
          where: {
            contractId:
              contract.id,
            status: {
              notIn: [
                ContractSessionStatus.COMPLETED,
                ContractSessionStatus.CANCELLED_BY_CLIENT,
                ContractSessionStatus.SERVICE_FAILURE,
              ],
            },
          },
        });

      if (
        openDates > 0
      ) {
        continue;
      }

      const result =
        await this.prisma.contract.updateMany({
          where: {
            id:
              contract.id,
            status:
              ContractStatus.ACTIVE,
          },
          data: {
            status:
              ContractStatus.COMPLETED,
          },
        });

      completed +=
        result.count;
    }

    return {
      scanned:
        contracts.length,
      completed,
    };
  }

  private message(
    error: unknown,
  ) {
    return error instanceof Error
      ? error.message
      : String(error);
  }
}
