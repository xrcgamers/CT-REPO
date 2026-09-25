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

  ContractFailureReason,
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

/*
 * ContractSession.scheduledStartAt is stored as an absolute UTC instant.
 *
 * Example:
 *
 * 08:00 Uganda
 * -> 05:00 UTC
 *
 * Therefore automation MUST NOT apply another Uganda offset.
 *
 * All comparisons in this service are elapsed-time comparisons between
 * absolute instants.
 */
const CONTRACT_MATERIALIZE_MIN_HOURS_AHEAD = 24;

const CONTRACT_REMINDER_HOURS_AHEAD = 24;

const HOUR_MS =
  60 *
  60 *
  1000;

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

  // ===========================================================================
  // MAINTENANCE ENTRY POINT
  // ===========================================================================

  async runMaintenance() {
  const startedAt =
    new Date();

  /*
   * First make sure staff-approved contracts waiting for a
   * caretaker are automatically matched.
   *
   * This also picks up contracts whose previous caretaker
   * declined because decline clears primaryCaretakerId while
   * keeping PENDING_CT_CONFIRMATION.
   */
  const primaryMatching =
    await this.matchPendingPrimaryCaretakers();

  const rolling =
    await this.fillRollingWindows();

    const reliefFailures =
      await this.failExpiredUnresolvedRelief();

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
  primaryMatching,
  rolling,

      reliefFailures,

      reconciled,

      materialized,

      reminders,

      completedContracts,
    };
  }

  // ===========================================================================
  // ROLLING CONTRACT SESSION GENERATION
  // ===========================================================================


  async matchPrimaryCaretaker(
  contractId: string,
) {
  return this.operations.matchPrimaryCaretakerAutomatically(
    contractId,
  );
}

  // ===========================================================================
  // UNRESOLVED RELIEF AT SERVICE START
  // ===========================================================================

  private async failExpiredUnresolvedRelief() {
    const now =
      new Date();

    /*
     * A relief request can remain open while Caretake continues
     * matching or staff intervene manually.
     *
     * Once the scheduled service start has arrived, however,
     * an unresolved relief request can no longer become the
     * scheduled care service without changing history.
     */
    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          scheduledStartAt: {
            lte:
              now,
          },

          status: {
            in: [
              ContractSessionStatus.RELIEF_REQUESTED,
              ContractSessionStatus.RELIEF_MATCHING,
            ],
          },

          /*
           * If an operational booking already exists, another
           * operational workflow owns the outcome.
           */
          booking:
            null,
        },

        include: {
          contract: {
            select: {
              id:
                true,

              publicCode:
                true,

              clientId:
                true,
            },
          },

          assignedCaretaker: {
            select: {
              userId:
                true,
            },
          },
        },

        orderBy: {
          scheduledStartAt:
            'asc',
        },

        take:
          250,
      });

    if (
      rows.length ===
      0
    ) {
      return {
        failed:
          0,
      };
    }

    let failed =
      0;

    for (
      const row of rows
    ) {
      try {
        /*
         * updateMany makes this race-safe:
         * if staff/client resolves relief between the query above
         * and this mutation, the status predicate prevents us from
         * overwriting the newly resolved session.
         */
        const result =
          await this.prisma.contractSession.updateMany({
            where: {
              id:
                row.id,

              status: {
                in: [
                  ContractSessionStatus.RELIEF_REQUESTED,
                  ContractSessionStatus.RELIEF_MATCHING,
                ],
              },

              booking:
                null,
            },

            data: {
              status:
                ContractSessionStatus.SERVICE_FAILURE,

              failureReason:
                ContractFailureReason.CT_UNAVAILABLE_NO_RELIEF,

              proposedReliefCaretakerId:
                null,
            },
          });

        if (
          result.count ===
          0
        ) {
          continue;
        }

        failed +=
          1;

        /*
         * Any pending relief-management notification for this
         * session is now historical rather than actionable.
         */
        try {
          await this.prisma.notification.updateMany({
            where: {
              referenceType:
                'CONTRACT_SESSION',

              type: {
                in: [
                  NotificationType.CONTRACT_RELIEF_REQUIRED,
                  NotificationType.CONTRACT_ACTION_REQUIRED,
                ],
              },

              referenceId:
                row.id,

              actionRequired:
                true,
            },

            data: {
              actionRequired:
                false,
            },
          });
        } catch {
          // Notification cleanup is secondary.
        }

        // --------------------------------------------------------------
        // Client notification
        // --------------------------------------------------------------

        try {
          await this.notifications.create({
            userId:
              row.contract.clientId,

            type:
              NotificationType.CONTRACT_RELIEF_REQUIRED,

            title:
              'Care session could not be covered',

            body:
              `Caretake could not secure a replacement caretaker in time for your scheduled session in contract ${row.contract.publicCode}. The session has been marked as a service failure and will be reviewed for resolution.`,

            data: {
              contractId:
                row.contract.id,

              contractSessionId:
                row.id,

              publicCode:
                row.contract.publicCode,

              scheduledStartAt:
                row.scheduledStartAt,

              failureReason:
                'CT_UNAVAILABLE_NO_RELIEF',

              action:
                'CONTRACT_SESSION_SERVICE_FAILURE',
            },

            referenceType:
              'CONTRACT_SESSION',

            referenceId:
              row.id,

            actionRequired:
              false,

            sendPush:
              true,
          });
        } catch {
          // Session failure already committed.
        }

        // --------------------------------------------------------------
        // Original caretaker notification
        // --------------------------------------------------------------

        if (
          row.assignedCaretaker
            ?.userId
        ) {
          try {
            await this.notifications.create({
              userId:
                row.assignedCaretaker.userId,

              type:
                NotificationType.SYSTEM,

              title:
                'Relief request closed',

              body:
                `A replacement was not confirmed in time for your session in contract ${row.contract.publicCode}. The care session has been marked as a service failure.`,

              data: {
                contractId:
                  row.contract.id,

                contractSessionId:
                  row.id,

                publicCode:
                  row.contract.publicCode,

                failureReason:
                  'CT_UNAVAILABLE_NO_RELIEF',

                action:
                  'RELIEF_SERVICE_FAILURE',
              },

              referenceType:
                'CONTRACT_SESSION',

              referenceId:
                row.id,

              actionRequired:
                false,

              sendPush:
                true,
            });
          } catch {
            // Session failure already committed.
          }
        }
      } catch {
        /*
         * One bad session must not stop the maintenance run from
         * processing other contracts.
         */
      }
    }

    return {
      failed,
    };
  }

  private async matchPendingPrimaryCaretakers() {
  /*
   * Only contracts with no current primary caretaker need
   * automatic matching.
   *
   * A caretaker decline clears primaryCaretakerId, so the
   * same contract naturally becomes eligible for rematching
   * during the next maintenance cycle.
   */
  const pending =
    await this.prisma.contract.findMany({
      where: {
        status:
          ContractStatus.PENDING_CT_CONFIRMATION,

        primaryCaretakerId:
          null,

        clientAcceptedAt: {
          not: null,
        },
      },

      select: {
        id:
          true,
      },

      take:
        500,
    });

  let matched =
    0;

  let unmatched =
    0;

  let failed =
    0;

  for (
    const contract of
      pending
  ) {
    try {
      const result =
        await this.operations.matchPrimaryCaretakerAutomatically(
          contract.id,
        );

      if (
        result.success &&
        !result.skipped
      ) {
        matched +=
          1;
      } else {
        unmatched +=
          1;
      }
    } catch (
      error
    ) {
      failed +=
        1;

      this.logger.warn(
        `Primary caretaker matching failed for contract ${contract.id}: ${this.message(error)}`,
      );
    }
  }

  return {
    scanned:
      pending.length,

    matched,
    unmatched,
    failed,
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
        /*
         * ContractService owns ContractSession generation.
         *
         * This service must not duplicate recurrence or timezone
         * calculations.
         */
        await this.contracts.generateRollingSessions(
          contract.id,
        );

        processed +=
          1;
      } catch (
        error
      ) {
        failed +=
          1;

        this.logger.warn(
          `Rolling generation failed for contract ${contract.id}: ${this.message(
            error,
          )}`,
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

  // ===========================================================================
  // CONTRACT SESSION -> BOOKING MATERIALIZATION
  // ===========================================================================

  private async materializeUpcomingDates() {
    const now =
      new Date();

    /*
     * Operational materialization window:
     *
     * earliest = 24 hours before care
     * latest   = configured upper boundary, normally 48 hours
     *
     * Example:
     *
     * scheduledStartAt = Monday 08:00 Uganda / 05:00 UTC
     *
     * This occurrence becomes eligible between:
     *
     * Saturday 08:00 Uganda / 05:00 UTC  (48h)
     * Sunday   08:00 Uganda / 05:00 UTC  (24h)
     *
     * No timezone conversion belongs here because scheduledStartAt
     * is already the correct physical instant.
     */
    const lowerBoundary =
      new Date(
        now.getTime() +
          CONTRACT_MATERIALIZE_MIN_HOURS_AHEAD *
            HOUR_MS,
      );

    const upperBoundary =
      new Date(
        now.getTime() +
          CONTRACT_MATERIALIZE_HOURS_AHEAD *
            HOUR_MS,
      );

    /*
     * Defensive configuration check.
     *
     * If the configured upper boundary is less than the MVP1
     * 24-hour lower boundary, there can be no valid materialization
     * window.
     */
    if (
      CONTRACT_MATERIALIZE_HOURS_AHEAD <
      CONTRACT_MATERIALIZE_MIN_HOURS_AHEAD
    ) {
      this.logger.error(
        `Invalid contract materialization configuration: CONTRACT_MATERIALIZE_HOURS_AHEAD=${CONTRACT_MATERIALIZE_HOURS_AHEAD}`,
      );

      return {
        scanned: 0,
        created: 0,
        idempotent: 0,
        failed: 0,
        skipped:
          'INVALID_MATERIALIZATION_WINDOW',
      };
    }

    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          contract: {
            status:
              ContractStatus.ACTIVE,
          },

          /*
           * Materialize only when the occurrence is between
           * 24h and the configured upper boundary before care.
           */
          scheduledStartAt: {
            gte:
              lowerBoundary,

            lte:
              upperBoundary,
          },

          /*
           * ContractSession -> Booking is one-to-one.
           */
          booking:
            null,

          assignedCaretakerId: {
            not:
              null,
          },

          /*
           * Pending time changes and unresolved relief are
           * intentionally excluded.
           */
          status: {
            in: [
              ContractSessionStatus.SCHEDULED,
              ContractSessionStatus.CLIENT_CONFIRMED,
              ContractSessionStatus.CONFIRMED,
            ],
          },

          /*
           * Primary/current caretaker:
           * isReliefCaretaker = false
           *
           * Relief caretaker:
           * materialize only after client approval.
           */
          OR: [
            {
              isReliefCaretaker:
                false,
            },

            {
              isReliefCaretaker:
                true,

              reliefApprovedAt: {
                not:
                  null,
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
        /*
         * ContractOperationsService owns the actual:
         *
         * ContractSession
         *      -> Booking
         *      -> CaretakerAssignment
         *      -> Session
         *
         * bridge.
         */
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
          created +=
            1;
        }
      } catch (
        error
      ) {
        failed +=
          1;

        this.logger.warn(
          `Materialization failed for contract session ${row.id}: ${this.message(
            error,
          )}`,
        );
      }
    }

    return {
      scanned:
        rows.length,

      created,

      idempotent,

      failed,

      window: {
        from:
          lowerBoundary,

        to:
          upperBoundary,
      },
    };
  }

  // ===========================================================================
  // 24-HOUR REMINDERS
  // ===========================================================================

  private async send24HourReminders() {
    const now =
      new Date();

    const cutoff =
      new Date(
        now.getTime() +
          CONTRACT_REMINDER_HOURS_AHEAD *
            HOUR_MS,
      );

    /*
     * We intentionally select every unsent occurrence between now
     * and +24h.
     *
     * This makes reminder delivery resilient to a maintenance worker
     * not executing at exactly T-24h.
     */
    const rows =
      await this.prisma.contractSession.findMany({
        where: {
          contract: {
            status:
              ContractStatus.ACTIVE,
          },

          scheduledStartAt: {
            gt:
              now,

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
            not:
              null,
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

            /*
             * API timestamps remain ISO UTC instants.
             *
             * Mobile is responsible for rendering them in the
             * user's local timezone.
             */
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

        /*
         * updateMany makes the marker write safe if another worker
         * already marked the occurrence.
         *
         * NotificationService itself should ultimately provide a
         * durable idempotency key if maintenance can run concurrently.
         */
        const marked =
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

        if (
          marked.count >
          0
        ) {
          sent +=
            1;
        }
      } catch (
        error
      ) {
        failed +=
          1;

        this.logger.warn(
          `24h reminder failed for contract session ${row.id}: ${this.message(
            error,
          )}`,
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

  // ===========================================================================
  // OPERATIONAL COMPLETION RECONCILIATION
  // ===========================================================================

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
      rows.length ===
      0
    ) {
      return {
        reconciled:
          0,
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

  // ===========================================================================
  // CONTRACT COMPLETION
  // ===========================================================================

  private async completeEndedContracts() {
    const now =
      new Date();

    /*
     * Contract.endDate is a calendar DATE KEY, not a wall-clock
     * end-of-service instant.
     *
     * A contract should only be completed when:
     *
     * 1. its calendar range has ended; and
     * 2. every generated ContractSession is terminal.
     *
     * We derive today's Uganda DATE KEY so a UTC server does not
     * accidentally consider a Uganda contract ended several hours
     * too early or too late.
     */
    const todayUgandaDateKey =
      this.ugandaDateKey(
        now,
      );

    const contracts =
      await this.prisma.contract.findMany({
        where: {
          status:
            ContractStatus.ACTIVE,

          endDate: {
            lt:
              todayUgandaDateKey,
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
        openDates >
        0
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

  // ===========================================================================
  // UGANDA DATE HELPERS
  // ===========================================================================

  /**
   * Convert an absolute instant into the project's UTC-midnight
   * DATE KEY representing the Uganda calendar date.
   *
   * Example:
   *
   * 2026-09-05T22:30:00Z
   * =
   * 2026-09-06 01:30 Uganda
   *
   * Result:
   *
   * 2026-09-06T00:00:00.000Z
   */
  private ugandaDateKey(
    instant: Date,
  ) {
    const UGANDA_OFFSET_MS =
      3 *
      HOUR_MS;

    const ugandaClock =
      new Date(
        instant.getTime() +
          UGANDA_OFFSET_MS,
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

  // ===========================================================================
  // ERROR LOGGING
  // ===========================================================================

  private message(
    error: unknown,
  ) {
    return error instanceof Error
      ? error.message
      : String(error);
  }
}