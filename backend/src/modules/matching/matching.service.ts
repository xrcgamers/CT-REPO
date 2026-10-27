// CARETAKE_WITHDRAW_REMATCH_CLIENT_CANCEL_V1
// CARETAKE_MATCHING_IMMEDIATE_ERROR_LOG_V1_1
// CARETAKE_CONFIRM_MATCHING_IMMEDIATE_KICK_TYPE_FIX_V1
// CARETAKE_CONFIRM_MATCHING_IMMEDIATE_KICK_V1
// CARETAKE_MATCHING_TIMEOUT_STALE_CLEANUP_V1_1
// CARETAKE_ASSIGNMENT_OFFER_NOTIFICATION_V1
// CARETAKE_PRODUCTION_RUNTIME_HARDENING_V1
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentAttemptStatus,
  AssignmentStatus,
  AssignmentType,
  AvailabilityStatus,
  BookingStatus,
  CommissionStatus,
  ContractSessionStatus,
  NotificationType,
  CaretakerStatus,
  Prisma,
  ReservationStatus,
  ServiceType,
  SessionActivityStatus,
  SessionStatus,
  UserStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { DistanceAllowanceService } from '../pricing/distance-allowance.service';
import { MatchingQueueService } from './matching-queue.service';
import { haversineDistanceMeters } from './geo.util';
import { generalizeBookingLocation } from './location-privacy.util';
import {
  CaretakerScheduleService,
} from '../scheduling/caretaker-schedule.service';
import {
  NotificationService,
} from '../communications/notification.service';

const OFFER_SECONDS = 60;
const CYCLE_SECONDS = 5 * 60;
const BANDS = [
  { min: 0, max: 3_000, label: '0-3_KM' },
  { min: 3_000, max: 6_000, label: '3-6_KM' },
  { min: 6_000, max: 10_000, label: '6-10_KM' },
  { min: 10_000, max: 15_000, label: '10-15_KM' },
] as const;

@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingQueue: MatchingQueueService,
    private readonly pricingService: PricingService,
    private readonly distanceAllowanceService: DistanceAllowanceService,
    private readonly caretakerScheduleService: CaretakerScheduleService,
    private readonly notifications: NotificationService,
  ) {}

  async scheduleDeferredMatching(
    bookingId: string,
    requestedStartAt: Date,
  ) {
    const startMatchingAt = new Date(
      requestedStartAt.getTime() - 48 * 60 * 60 * 1000,
    );
    await this.matchingQueue.scheduleDeferredMatching(
      bookingId,
      requestedStartAt,
      startMatchingAt,
    );
    return {
      success: true,
      deferred: true,
      bookingId,
      matchingStartsAt: startMatchingAt.toISOString(),
    };
  }

  async retryClientMatching(
    userId: string,
    bookingId: string,
  ) {
    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },
        select: {
          id: true,
          clientId: true,
          status: true,
          matchingCycleNumber: true,
        },
      });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message:
          'We could not find this booking.',
      });
    }

    if (booking.clientId !== userId) {
      throw new ForbiddenException({
        code: 'BOOKING_ACCESS_DENIED',
        message:
          'You do not have access to this booking.',
      });
    }

    if (
      booking.status ===
      BookingStatus.AWAITING_CLIENT_CONFIRMATION
    ) {
      return {
        success: true,
        retried: false,
        reason:
          'CLIENT_QUOTE_ALREADY_PENDING',
      };
    }

    if (
      booking.status !==
        BookingStatus.MATCHING &&
      booking.status !==
        BookingStatus.SUBMITTED &&
      booking.status !==
        BookingStatus.EXPIRED
    ) {
      throw new BadRequestException({
        code:
          'MATCHING_RETRY_NOT_AVAILABLE',
        message:
          'This booking is no longer waiting for caretaker matching.',
      });
    }

    const now =
      new Date();

    const restarted =
      await this.prisma.booking.update({
        where: {
          id: booking.id,
        },
        data: {
          status:
            BookingStatus.MATCHING,
          matchingCycleStartedAt:
            now,
          matchingCycleNumber: {
            increment: 1,
          },
        },
        select: {
          id: true,
          matchingCycleNumber: true,
          matchingCycleStartedAt: true,
        },
      });

    await this.scheduleMatchingCycleTimeout(
      restarted.id,
      restarted.matchingCycleNumber,
      restarted.matchingCycleStartedAt ??
        now,
    );

    const matching =
      await this.offerNextCandidate(
        booking.id,
      );

    return {
      success: true,
      retried: true,
      data: {
        matching,
      },
    };
  }

  async startMatching(
    bookingId: string,
  ) {
    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },
        select: {
          id: true,
          status: true,
          requestedStartAt: true,
          matchingCycleStartedAt: true,
          matchingCycleNumber: true,
        },
      });

    if (!booking) {
      return {
        success: true,
        skipped: true,
        reason: 'BOOKING_NOT_FOUND',
      };
    }

    if (
      [
        BookingStatus.CANCELLED,
        BookingStatus.COMPLETED,
        BookingStatus.EXPIRED,
      ].some(
        (status) =>
          status === booking.status,
      )
    ) {
      return {
        success: true,
        skipped: true,
        reason:
          'BOOKING_NO_LONGER_MATCHABLE',
      };
    }

    if (
      booking.status ===
        BookingStatus.SCHEDULED &&
      booking.requestedStartAt
    ) {
      const earliestStart =
        booking.requestedStartAt.getTime() -
        48 * 60 * 60 * 1000;

      if (Date.now() < earliestStart) {
        return {
          success: true,
          skipped: true,
          reason: 'DEFERRED_JOB_STALE',
        };
      }

      const now =
        new Date();

      const claimed =
        await this.prisma.booking.updateMany({
          where: {
            id: booking.id,
            status:
              BookingStatus.SCHEDULED,
            matchingCycleStartedAt:
              null,
          },
          data: {
            status:
              BookingStatus.MATCHING,
            matchingCycleStartedAt:
              now,
            matchingCycleNumber: {
              increment: 1,
            },
          },
        });

      if (claimed.count === 0) {
        return {
          success: true,
          skipped: true,
          reason:
            'MATCHING_ALREADY_STARTED',
        };
      }

      const started =
        await this.prisma.booking.findUnique({
          where: {
            id: booking.id,
          },
          select: {
            matchingCycleNumber: true,
            matchingCycleStartedAt: true,
          },
        });

      if (
        started?.matchingCycleStartedAt
      ) {
        await this.scheduleMatchingCycleTimeout(
          booking.id,
          started.matchingCycleNumber,
          started.matchingCycleStartedAt,
        );
      }
    } else if (
      booking.status !==
        BookingStatus.SUBMITTED &&
      booking.status !==
        BookingStatus.MATCHING
    ) {
      return {
        success: true,
        skipped: true,
        reason:
          'BOOKING_NO_LONGER_MATCHABLE',
      };
    } else if (
      booking.status ===
        BookingStatus.MATCHING &&
      booking.matchingCycleStartedAt
    ) {
      /*
       * Idempotent recovery path. If startMatching is invoked again for an
       * already-running cycle, make sure the timeout job exists.
       */
      await this.scheduleMatchingCycleTimeout(
        booking.id,
        booking.matchingCycleNumber,
        booking.matchingCycleStartedAt,
      );
    }

    return this.offerNextCandidate(
      booking.id,
    );
  }

  async listCaretakerAssignments(userId: string) {
    const caretaker = await this.getCaretakerForUser(userId);
    const assignments = await this.prisma.caretakerAssignment.findMany({
      where: { caretakerId: caretaker.id },
      include: {
        booking: {
          include: {
            serviceLocation: true,
            pricingSnapshot: true,
            activities: { where: { removedAt: null }, orderBy: { sortOrder: 'asc' } },
            client: {
              select: {
                id: true, firstName: true, lastName: true,
                /* phone is intentionally not exposed to CT in MVP1 */
                profilePhoto: true,
              },
            },
            session: {
              include: { activities: { orderBy: { createdAt: 'asc' } } },
            },
          },
        },
      },
      orderBy: { scheduledStartAt: 'asc' },
    });
    return { success: true, data: assignments };
  }

  async getClientMatchingStatus(
    userId: string,
    bookingId: string,
  ) {
    const booking =
      await this.prisma.booking.findFirst({
        where: {
          id: bookingId,
          clientId: userId,
        },
        include: {
          pricingSnapshot: true,
        },
      });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message:
          'We could not find this booking.',
      });
    }

    const now =
      Date.now();

    const startedAt =
      booking.matchingCycleStartedAt;

    const elapsedSeconds =
      startedAt
        ? Math.max(
            0,
            Math.floor(
              (
                now -
                startedAt.getTime()
              ) /
                1000,
            ),
          )
        : 0;

    const remainingSeconds =
      booking.status ===
        BookingStatus.EXPIRED
        ? 0
        : Math.max(
            0,
            CYCLE_SECONDS -
              elapsedSeconds,
          );

    const stalled =
      booking.status ===
        BookingStatus.EXPIRED ||
      (
        booking.status ===
          BookingStatus.MATCHING &&
        Boolean(startedAt) &&
        remainingSeconds === 0
      );

    return {
      success: true,
      data: {
        bookingId:
          booking.id,
        status:
          booking.status,
        stalled,
        remainingSeconds,
        startedAt:
          startedAt?.toISOString() ??
          null,
        endsAt:
          startedAt
            ? new Date(
                startedAt.getTime() +
                  CYCLE_SECONDS *
                    1000,
              ).toISOString()
            : null,
        distanceBand:
          this.snapshotString(
            booking.pricingSnapshot
              ?.calculationDetails ??
              null,
            'distanceBand',
          ),
        actions:
          stalled
            ? [
                'RETRY_SEARCH',
                'SCHEDULE_INSTEAD',
                'CANCEL_BOOKING',
              ]
            : [],
      },
    };
  }

  async listCaretakerOffers(userId: string) {
    const caretaker = await this.getCaretakerForUser(userId);
    const now = new Date();
    const offers = await this.prisma.assignmentAttempt.findMany({
      where: {
        caretakerId: caretaker.id,
        status: AssignmentAttemptStatus.OFFERED,
        expiresAt: { gt: now },
      },
      include: {
        reservation: true,
        booking: {
          include: {
            pricingSnapshot: true,
            activities: { where: { removedAt: null }, orderBy: { sortOrder: 'asc' } },
          },
        },
      },
      orderBy: { offeredAt: 'asc' },
    });
    return { success: true, data: offers };
  }

  async handleOfferTimeout(attemptId: string, bookingId: string) {
    const attempt = await this.prisma.assignmentAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, bookingId: true, status: true, expiresAt: true },
    });
    if (!attempt) return { success: true, ignored: true, reason: 'ATTEMPT_NOT_FOUND' };
    if (attempt.bookingId !== bookingId) return { success: true, ignored: true, reason: 'BOOKING_MISMATCH' };
    if (attempt.status !== AssignmentAttemptStatus.OFFERED) {
      return { success: true, ignored: true, reason: 'ATTEMPT_ALREADY_RESOLVED' };
    }
    if (attempt.expiresAt.getTime() > Date.now()) {
      await this.matchingQueue.scheduleOfferTimeout(attempt.id, bookingId, attempt.expiresAt);
      return { success: true, rescheduled: true };
    }
    await this.expireAttempt(attempt.id);
    const next = await this.offerNextCandidate(bookingId);
    return { success: true, expired: true, cascaded: true, next };
  }

  async handleMatchingCycleTimeout(
    bookingId: string,
    cycleNumber: number,
  ) {
    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },
        select: {
          id: true,
          status: true,
          matchingCycleNumber: true,
          matchingCycleStartedAt: true,
        },
      });

    if (!booking) {
      return {
        success: true,
        ignored: true,
        reason: 'BOOKING_NOT_FOUND',
      };
    }

    if (
      booking.status !==
        BookingStatus.MATCHING
    ) {
      return {
        success: true,
        ignored: true,
        reason:
          'BOOKING_NO_LONGER_MATCHING',
      };
    }

    if (
      booking.matchingCycleNumber !==
      cycleNumber
    ) {
      return {
        success: true,
        ignored: true,
        reason:
          'STALE_MATCHING_CYCLE',
      };
    }

    if (
      !booking.matchingCycleStartedAt
    ) {
      return {
        success: true,
        ignored: true,
        reason:
          'MATCHING_CYCLE_NOT_STARTED',
      };
    }

    const expiresAt =
      new Date(
        booking.matchingCycleStartedAt
          .getTime() +
          CYCLE_SECONDS * 1000,
      );

    if (
      expiresAt.getTime() >
      Date.now()
    ) {
      await this.matchingQueue
        .scheduleMatchingCycleTimeout(
          booking.id,
          cycleNumber,
          expiresAt,
        );

      return {
        success: true,
        rescheduled: true,
        expiresAt:
          expiresAt.toISOString(),
      };
    }

    const now =
      new Date();

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          /*
           * Claim the exact active matching cycle first. This prevents a
           * delayed timeout for cycle N from expiring a retried cycle N+1.
           */
          const expired =
            await tx.booking.updateMany({
              where: {
                id: booking.id,
                status:
                  BookingStatus.MATCHING,
                matchingCycleNumber:
                  cycleNumber,
                matchingCycleStartedAt:
                  {
                    lte: new Date(
                      now.getTime() -
                        CYCLE_SECONDS *
                          1000,
                    ),
                  },
              },
              data: {
                status:
                  BookingStatus.EXPIRED,
              },
            });

          if (
            expired.count === 0
          ) {
            return {
              expired: false,
            };
          }

          await tx.assignmentAttempt
            .updateMany({
              where: {
                bookingId:
                  booking.id,
                matchingRound:
                  cycleNumber,
                status:
                  AssignmentAttemptStatus.OFFERED,
              },
              data: {
                status:
                  AssignmentAttemptStatus.TIMED_OUT,
                respondedAt:
                  now,
              },
            });

          await tx.caretakerReservation
            .updateMany({
              where: {
                bookingId:
                  booking.id,
                status:
                  ReservationStatus.ACTIVE,
              },
              data: {
                status:
                  ReservationStatus.EXPIRED,
                releasedAt:
                  now,
              },
            });

          return {
            expired: true,
          };
        },
        {
          isolationLevel:
            Prisma
              .TransactionIsolationLevel
              .Serializable,
        },
      );

    if (!result.expired) {
      return {
        success: true,
        ignored: true,
        reason:
          'MATCHING_CYCLE_ALREADY_RESOLVED',
      };
    }

    return {
      success: true,
      expired: true,
      bookingId:
        booking.id,
      cycleNumber,
      actions: [
        'RETRY_SEARCH',
        'SCHEDULE_INSTEAD',
        'CANCEL_BOOKING',
      ],
    };
  }

  async processExpiredMatchingCycles() {
    const now =
      Date.now();

    const matchingCutoff =
      new Date(
        now -
          CYCLE_SECONDS * 1000,
      );

    const overdue =
      await this.prisma.booking.findMany({
        where: {
          OR: [
            {
              status:
                BookingStatus.MATCHING,
              matchingCycleStartedAt: {
                lte:
                  matchingCutoff,
              },
            },
            {
              /*
               * SUBMITTED is transitional. If a crash or
               * worker interruption leaves it here for a
               * full matching window, close it instead of
               * leaving the client waiting indefinitely.
               */
              status:
                BookingStatus.SUBMITTED,
              updatedAt: {
                lte:
                  matchingCutoff,
              },
            },
          ],
        },
        select: {
          id: true,
          status: true,
          matchingCycleNumber: true,
        },
        take: 100,
      });

    let expired =
      0;

    for (const booking of overdue) {
      if (
        booking.status ===
        BookingStatus.SUBMITTED
      ) {
        const result =
          await this.prisma.booking.updateMany({
            where: {
              id:
                booking.id,
              status:
                BookingStatus.SUBMITTED,
              updatedAt: {
                lte:
                  matchingCutoff,
              },
            },
            data: {
              status:
                BookingStatus.EXPIRED,
            },
          });

        expired +=
          result.count;

        continue;
      }

      const result =
        await this.handleMatchingCycleTimeout(
          booking.id,
          booking.matchingCycleNumber,
        );

      if (
        result &&
        'expired' in result &&
        result.expired === true
      ) {
        expired += 1;
      }
    }

    /*
     * An unconfirmed quote is abandoned client intent.
     * After 24 hours, remove it from the active lifecycle
     * without deleting the historical row.
     */
    const abandonedCutoff =
      new Date(
        now -
          24 * 60 * 60 * 1000,
      );

    const abandoned =
      await this.prisma.booking.updateMany({
        where: {
          status:
            BookingStatus.AWAITING_CLIENT_CONFIRMATION,
          quoteConfirmedAt:
            null,
          updatedAt: {
            lte:
              abandonedCutoff,
          },
        },
        data: {
          status:
            BookingStatus.EXPIRED,
          quoteExpiresAt:
            null,
        },
      });

    return {
      success: true,
      scanned:
        overdue.length,
      expired,
      abandonedExpired:
        abandoned.count,
    };
  }

  private async scheduleMatchingCycleTimeout(
    bookingId: string,
    cycleNumber: number,
    startedAt: Date,
  ) {
    const expiresAt =
      new Date(
        startedAt.getTime() +
          CYCLE_SECONDS * 1000,
      );

    await this.matchingQueue
      .scheduleMatchingCycleTimeout(
        bookingId,
        cycleNumber,
        expiresAt,
      );
  }


  async acceptOffer(userId: string, attemptId: string) {
    try {
      return await this.acceptOfferTransaction(userId, attemptId);
    } catch (error) {
      /*
       * Two caretakers may tap Accept at nearly the same instant.
       * P2002 = partial unique-index winner already committed.
       * P2034 = serializable write conflict/deadlock.
       * Both are safe domain conflicts for the losing request.
       */
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' || error.code === 'P2034')
      ) {
        const caretaker = await this.getCaretakerForUser(userId);
        const attempt = await this.prisma.assignmentAttempt.findUnique({
          where: { id: attemptId },
          select: { bookingId: true },
        });

        if (attempt) {
          const winner = await this.prisma.caretakerAssignment.findFirst({
            where: {
              bookingId: attempt.bookingId,
              caretakerId: caretaker.id,
              status: AssignmentStatus.ACTIVE,
            },
            include: {
              booking: {
                include: {
                  serviceLocation: true,
                  pricingSnapshot: true,
                  session: true,
                },
              },
            },
          });

          if (winner) {
            return {
              success: true,
              idempotent: true,
              message: 'You have already accepted this booking.',
              data: {
                bookingId: attempt.bookingId,
                assignment: winner,
                session: winner.booking.session,
              },
            };
          }
        }

        throw new ConflictException({
          code: 'BOOKING_ALREADY_ASSIGNED',
          message: 'This booking has already been assigned to another caretaker.',
        });
      }
      throw error;
    }
  }

  private async acceptOfferTransaction(userId: string, attemptId: string) {
    const caretaker = await this.getCaretakerForUser(userId);
    const now = new Date();

    /*
     * Idempotent retry: the first Accept may have committed successfully
     * while the HTTP response was lost. If this same CT already owns the
     * active assignment for the offer's booking, return success instead of
     * reporting that another caretaker won.
     */
    const existingAttempt = await this.prisma.assignmentAttempt.findUnique({
      where: { id: attemptId },
      select: { bookingId: true, caretakerId: true, status: true },
    });

    if (!existingAttempt) {
      throw new NotFoundException('Assignment offer not found');
    }

    if (existingAttempt.caretakerId !== caretaker.id) {
      throw new ForbiddenException('This assignment offer does not belong to you');
    }

    if (existingAttempt.status === AssignmentAttemptStatus.ACCEPTED) {
      const existingAssignment = await this.prisma.caretakerAssignment.findFirst({
        where: {
          bookingId: existingAttempt.bookingId,
          caretakerId: caretaker.id,
          status: AssignmentStatus.ACTIVE,
        },
        include: {
          booking: {
            include: {
              serviceLocation: true,
              pricingSnapshot: true,
              session: true,
            },
          },
        },
      });

      if (existingAssignment) {
        return {
          success: true,
          idempotent: true,
          message: 'You have already accepted this booking.',
          data: {
            bookingId: existingAttempt.bookingId,
            assignment: existingAssignment,
            session: existingAssignment.booking.session,
          },
        };
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const attempt = await tx.assignmentAttempt.findUnique({
        where: { id: attemptId },
        include: {
          reservation: true,
          booking: {
            include: {
              contractSession: true,
              activities: { where: { removedAt: null }, orderBy: { sortOrder: 'asc' } },
              session: true,
            },
          },
        },
      });
      if (!attempt) throw new NotFoundException('Assignment offer not found');
      if (attempt.caretakerId !== caretaker.id) throw new ForbiddenException('This assignment offer does not belong to you');
      if (attempt.status !== AssignmentAttemptStatus.OFFERED || attempt.expiresAt <= now) {
        throw new BadRequestException({
        code: 'OFFER_NOT_AVAILABLE',
        message: 'This offer is no longer available.',
      });
      }
      if (!attempt.reservation || attempt.reservation.status !== ReservationStatus.ACTIVE ||
          attempt.reservation.expiresAt <= now) {
        throw new BadRequestException({
          code: 'OFFER_EXPIRED',
          message: 'This offer has expired. Please return to your available requests.',
        });
      }

      /*
 * Final schedule validation must happen inside the same
 * SERIALIZABLE transaction that claims the Booking.
 *
 * Do not call CaretakerScheduleService here because that
 * service uses the root Prisma client rather than `tx`.
 */

const assignmentConflict =
  await tx.caretakerAssignment.findFirst({
    where: {
      caretakerId:
        caretaker.id,

      status:
        AssignmentStatus.ACTIVE,

      bookingId: {
        not:
          attempt.bookingId,
      },

      scheduledStartAt: {
        lt:
          attempt.reservation.scheduledEndAt,
      },

      scheduledEndAt: {
        gt:
          attempt.reservation.scheduledStartAt,
      },
    },

    select: {
      id: true,
    },
  });

if (assignmentConflict) {
  throw new ConflictException({
    code:
      'CARETAKER_SCHEDULE_CONFLICT',

    message:
      'You already have another care assignment during this time.',
  });
}

/*
 * ContractSession itself reserves the caretaker's exact
 * care window.
 *
 * A Booking materialized from ContractSession X must ignore
 * X, otherwise it would conflict with its own reservation.
 */
const contractSessionConflict =
  await tx.contractSession.findFirst({
    where: {
      assignedCaretakerId:
        caretaker.id,

      status: {
        notIn: [
          ContractSessionStatus.CANCELLED_BY_CLIENT,
          ContractSessionStatus.SERVICE_FAILURE,
          ContractSessionStatus.COMPLETED,
        ],
      },

      scheduledStartAt: {
        lt:
          attempt.reservation.scheduledEndAt,
      },

      scheduledEndAt: {
        gt:
          attempt.reservation.scheduledStartAt,
      },

      ...(attempt.booking.contractSessionId
        ? {
            id: {
              not:
                attempt.booking.contractSessionId,
            },
          }
        : {}),
    },

    select: {
      id: true,
    },
  });

if (contractSessionConflict) {
  throw new ConflictException({
    code:
      'CARETAKER_SCHEDULE_CONFLICT',

    message:
      'You already have contract care scheduled during this time.',
  });
}
      /*
       * Race-safe booking claim.
       *
       * Under SERIALIZABLE isolation, only one acceptance transaction may
       * successfully move this still-matchable booking to CONFIRMED.
       * The conditional update also prevents a stale/duplicate accept from
       * claiming a booking that another CT already won.
       */
      const claimed = await tx.booking.updateMany({
        where: {
          id: attempt.bookingId,
          status: BookingStatus.MATCHING,
        },
        data: {
          status: BookingStatus.CONFIRMED,
          confirmedAt: now,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException({
          code: 'BOOKING_ALREADY_ASSIGNED',
          message: 'This booking has already been assigned to another caretaker.',
        });
      }

      const assignment = await tx.caretakerAssignment.create({
        data: {
          bookingId: attempt.bookingId,
          caretakerId: caretaker.id,
          type: AssignmentType.AUTOMATIC,
          status: AssignmentStatus.ACTIVE,
          scheduledStartAt: attempt.reservation.scheduledStartAt,
          scheduledEndAt: attempt.reservation.scheduledEndAt,
        },
      });

      let session = attempt.booking.session;
      if (!session) {
        session = await tx.session.create({
          data: {
            publicCode: this.generateSessionPublicCode(),
            bookingId: attempt.bookingId,
            clientId: attempt.booking.clientId,
            caretakerId: caretaker.id,
            status: SessionStatus.UPCOMING,
            scheduledStartAt: attempt.reservation.scheduledStartAt,
            scheduledEndAt: attempt.reservation.scheduledEndAt,
            activities: {
              create: attempt.booking.activities.map((activity) => ({
                sourceBookingActivityId: activity.id,
                title: activity.title,
                description: activity.description,
                createdById: activity.createdById,
                status: SessionActivityStatus.PENDING,
              })),
            },
          },
        });
      }

      await tx.assignmentAttempt.update({
        where: { id: attempt.id },
        data: { status: AssignmentAttemptStatus.ACCEPTED, respondedAt: now },
      });
      await tx.caretakerReservation.update({
        where: { id: attempt.reservation.id },
        data: { status: ReservationStatus.CONVERTED, convertedAt: now },
      });
      await tx.assignmentAttempt.updateMany({
        where: {
          bookingId: attempt.bookingId,
          id: { not: attempt.id },
          status: AssignmentAttemptStatus.OFFERED,
        },
        data: { status: AssignmentAttemptStatus.CANCELLED, respondedAt: now },
      });
      await tx.caretakerReservation.updateMany({
        where: {
          bookingId: attempt.bookingId,
          id: { not: attempt.reservation.id },
          status: ReservationStatus.ACTIVE,
        },
        data: { status: ReservationStatus.RELEASED, releasedAt: now },
      });

      if (attempt.booking.contractId) {
        const isRelief =
          attempt.booking.contractSession?.status === ContractSessionStatus.RELIEF_MATCHING;

        if (!isRelief) {
          // A normally accepted eligible CT becomes the continuity preference
          // for later sessions. Eligibility is never bypassed.
          await tx.contract.update({
            where: { id: attempt.booking.contractId },
            data: { primaryCaretakerId: caretaker.id },
          });
          await tx.booking.updateMany({
            where: {
              contractId: attempt.booking.contractId,
              status: BookingStatus.SCHEDULED,
              requestedStartAt: { gt: attempt.booking.requestedStartAt },
            },
            data: { preferredCaretakerId: caretaker.id },
          });
        }

        await tx.contractSession.updateMany({
          where: { booking: { id: attempt.bookingId } },
          data: {
            assignedCaretakerId: caretaker.id,
            status: ContractSessionStatus.CONFIRMED,
            isReliefCaretaker: isRelief,
          },
        });
      }

      return { assignment, session, bookingId: attempt.bookingId };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 10_000,
    });

    await this.prisma.caretakerProfile.update({
      where: { id: caretaker.id },
      data: { availabilityStatus: AvailabilityStatus.BUSY },
    });

    return { success: true, message: 'Assignment accepted successfully', data: result };
  }

  async withdrawAcceptedAssignment(
    userId: string,
    assignmentId: string,
    reason: string,
  ) {
    const caretaker = await this.getCaretakerForUser(userId);
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length < 3) {
      throw new BadRequestException({
        code: 'WITHDRAWAL_REASON_REQUIRED',
        message: 'Please enter a reason of at least 3 characters before withdrawing from this booking.',
      });
    }

    const assignment = await this.prisma.caretakerAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        booking: { include: { contractSession: true, session: { include: { pin: true } } } },
      },
    });
    if (!assignment) {
      throw new NotFoundException({
        code: 'ASSIGNMENT_NOT_FOUND',
        message: 'We could not find this caretaker assignment.',
      });
    }
    if (assignment.caretakerId !== caretaker.id) {
      throw new ForbiddenException({
        code: 'ASSIGNMENT_NOT_AVAILABLE',
        message: 'This caretaker assignment is not available for your account.',
      });
    }
    if (assignment.status !== AssignmentStatus.ACTIVE) {
      throw new BadRequestException({
        code: 'ASSIGNMENT_NOT_ACTIVE',
        message: 'This caretaker assignment is no longer active.',
      });
    }

    const session = assignment.booking.session;
    const verificationUsed =
      Boolean(session?.pin?.consumedAt) ||
      session?.status === SessionStatus.IN_PROGRESS;

    if (verificationUsed) {
      throw new BadRequestException({
        code: 'CARETAKER_WITHDRAWAL_LOCKED',
        message: 'You can no longer withdraw from this booking because the client verification code has already been confirmed. Use Report Problem if you need help during the active session.',
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.caretakerAssignment.update({
        where: { id: assignment.id },
        data: {
          status: AssignmentStatus.CANCELLED,
        },
      });
      if (session) {
        await tx.session.delete({ where: { id: session.id } });
      }
      await tx.booking.update({
        where: { id: assignment.bookingId },
        data: {
          status: BookingStatus.MATCHING,
          confirmedAt: null,
          matchingCycleStartedAt: now,
          matchingCycleNumber: { increment: 1 },
        },
      });
      if (assignment.booking.contractSessionId) {
        await tx.contractSession.update({
          where: { id: assignment.booking.contractSessionId },
          data: {
            status: ContractSessionStatus.RELIEF_MATCHING,
            assignedCaretakerId: null,
            reliefRequestedAt: now,
          },
        });
      }
    });

    const restartedBooking =
      await this.prisma.booking.findUnique({
        where: {
          id: assignment.bookingId,
        },
        select: {
          matchingCycleNumber: true,
          matchingCycleStartedAt: true,
        },
      });

    if (
      restartedBooking
        ?.matchingCycleStartedAt
    ) {
      await this.scheduleMatchingCycleTimeout(
        assignment.bookingId,
        restartedBooking.matchingCycleNumber,
        restartedBooking.matchingCycleStartedAt,
      );
    }

    await this.prisma.caretakerProfile.update({
      where: { id: caretaker.id },
      data: { availabilityStatus: AvailabilityStatus.AVAILABLE },
    });

    try {
      await this.notifications.create({
        userId:
          assignment.booking.clientId,
        type:
          NotificationType.BOOKING_MATCHING,
        title:
          'Finding another caretaker',
        body:
          'Your previous caretaker is no longer available. Caretake is finding another available caretaker now.',
        referenceType:
          'BOOKING',
        referenceId:
          assignment.bookingId,
        actionRequired:
          false,
        sendPush:
          true,
        data: {
          bookingId:
            assignment.bookingId,
          route:
            `/(client)/booking/${assignment.bookingId}`,
          action:
            'VIEW_BOOKING',
          reason:
            'CARETAKER_WITHDREW',
        },
      });
    } catch {
      /*
       * Rematching is authoritative. Notification delivery must not prevent
       * the replacement search from continuing.
       */
    }

    const nextMatchingStep =
      await this.offerNextCandidate(
        assignment.bookingId,
        [caretaker.id],
      );

    return {
      success: true,
      message: 'You have withdrawn from this booking. Caretake is searching for another caretaker.',
      data: {
        bookingId: assignment.bookingId,
        assignmentId,
        nextMatchingStep,
      },
    };
  }

  async declineOffer(userId: string, attemptId: string) {
    const caretaker = await this.getCaretakerForUser(userId);
    const attempt = await this.prisma.assignmentAttempt.findUnique({
      where: { id: attemptId }, include: { reservation: true },
    });
    if (!attempt) throw new NotFoundException('Assignment offer not found');
    if (attempt.caretakerId !== caretaker.id) throw new ForbiddenException('This assignment offer does not belong to you');
    if (attempt.status !== AssignmentAttemptStatus.OFFERED) throw new BadRequestException({
        code: 'OFFER_NOT_AVAILABLE',
        message: 'This offer is no longer available.',
      });

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.assignmentAttempt.update({
        where: { id: attempt.id },
        data: { status: AssignmentAttemptStatus.DECLINED, respondedAt: now },
      });
      if (attempt.reservation?.status === ReservationStatus.ACTIVE) {
        await tx.caretakerReservation.update({
          where: { id: attempt.reservation.id },
          data: { status: ReservationStatus.RELEASED, releasedAt: now },
        });
      }
    });
    const nextMatchingStep = await this.offerNextCandidate(attempt.bookingId);
    return { success: true, message: 'Assignment declined successfully', data: { bookingId: attempt.bookingId, attemptId, nextMatchingStep } };
  }

  async processExpiredOffers() {
    const expired = await this.prisma.assignmentAttempt.findMany({
      where: { status: AssignmentAttemptStatus.OFFERED, expiresAt: { lte: new Date() } },
      select: { id: true, bookingId: true },
      take: 100,
    });
    for (const item of expired) {
      await this.handleOfferTimeout(item.id, item.bookingId);
    }
    return { success: true, processed: expired.length };
  }

  async confirmClientQuote(userId: string, bookingId: string) {
    const now = new Date();

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        pricingSnapshot: true,
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }

    if (booking.clientId !== userId) {
      throw new ForbiddenException({
        code: 'BOOKING_ACCESS_DENIED',
        message: 'You do not have access to this booking.',
      });
    }

    /*
     * Confirmation is an externally retried operation. A client may retry
     * after the first POST committed but its response was lost, or a fast
     * double-tap may reach the API after the first request moved the booking
     * to MATCHING. Treat that already-confirmed state as success.
     */
    if (
      booking.quoteConfirmedAt &&
      (
        booking.status === BookingStatus.MATCHING ||
        booking.status === BookingStatus.CONFIRMED
      )
    ) {
      return {
        success: true,
        idempotent: true,
        message:
          booking.status === BookingStatus.CONFIRMED
            ? 'This booking is already confirmed.'
            : 'This booking price was already confirmed and caretaker matching is in progress.',
        data: {
          bookingId: booking.id,
          status: booking.status,
        },
      };
    }

    if (
      booking.status !==
      BookingStatus.AWAITING_CLIENT_CONFIRMATION
    ) {
      throw new BadRequestException({
        code:
          'BOOKING_NOT_AWAITING_CONFIRMATION',
        message:
          'This booking is no longer waiting for price confirmation.',
      });
    }

    if (!booking.pricingSnapshot) {
      throw new BadRequestException({
        code: 'QUOTE_NOT_AVAILABLE',
        message: 'The booking price is not available. Please get a new price and try again.',
      });
    }

    if (booking.quoteExpiresAt && booking.quoteExpiresAt <= now) {
      await this.expireClientQuote(booking.id);
      throw new BadRequestException({
        code: 'QUOTE_EXPIRED',
        message: 'This price has expired. Please get a new price before continuing.',
      });
    }

    /*
     * There are two valid confirmation paths in MVP1:
     *
     * 1. Initial Step 6 confirmation:
     *    The protected base-care quote exists, but no caretaker has been
     *    reserved or alerted. Confirmation starts the 5-minute matching cycle.
     *
     * 2. Distance-price confirmation:
     *    Matching found a farther caretaker and created a higher quote plus
     *    a silent reservation. Confirmation converts that reservation into
     *    the first visible 60-second caretaker offer.
     */
    const reservation = await this.prisma.caretakerReservation.findFirst({
      where: {
        bookingId,
        status: ReservationStatus.ACTIVE,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!reservation) {
      const claimed = await this.prisma.booking.updateMany({
        where: {
          id: bookingId,
          status: BookingStatus.AWAITING_CLIENT_CONFIRMATION,
          quoteConfirmedAt: null,
        },
        data: {
          status: BookingStatus.MATCHING,
          quoteConfirmedAt: now,
          quoteExpiresAt: null,
          matchingCycleStartedAt: now,
          matchingCycleNumber: { increment: 1 },
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException({
          code: 'BOOKING_CONFIRMATION_CONFLICT',
          message: 'This booking was already confirmed. Refresh the booking to see its current status.',
        });
      }

      const startedBooking =
        await this.prisma.booking.findUnique({
          where: {
            id: bookingId,
          },
          select: {
            matchingCycleNumber: true,
            matchingCycleStartedAt: true,
          },
        });

      if (
        startedBooking
          ?.matchingCycleStartedAt
      ) {
        await this.scheduleMatchingCycleTimeout(
          bookingId,
          startedBooking.matchingCycleNumber,
          startedBooking.matchingCycleStartedAt,
        );
      }

      /*
       * CARETAKE_CONFIRM_MATCHING_HANDOFF_V1
       *
       * Confirmation is already durable at this point. Do not run candidate
       * selection inside the confirmation HTTP request: a routing/pricing/
       * eligibility failure must not make the Client believe confirmation
       * failed after the Booking has already moved to MATCHING.
       *
       * Reuse the existing deferred-start queue as an immediate matching
       * handoff. startMatching() is idempotent for an active MATCHING cycle
       * and will call offerNextCandidate() in the worker.
       */
      await this.matchingQueue.scheduleDeferredMatching(
        bookingId,
        booking.requestedStartAt,
        now,
      );

      /*
       * CARETAKE_CONFIRM_MATCHING_IMMEDIATE_KICK_V1
       *
       * The durable queue remains the recovery path, but ordinary bookings
       * must not depend on an immediate BullMQ job being consumed before the
       * first caretaker offer is created.
       *
       * Kick candidate selection now after confirmation has already committed.
       * Any exception is contained so the Client never receives a false
       * confirmation failure. The queued job can safely retry because
       * offerNextCandidate() is idempotent when an OFFERED attempt exists.
       */
      let matching: unknown = {
        queued: true,
        bookingId,
      };

      try {
        matching =
          await this.offerNextCandidate(
            bookingId,
          );
      } catch (error) {
        /*
         * CARETAKE_MATCHING_IMMEDIATE_ERROR_LOG_V1_1
         *
         * Confirmation is already durable, so do not fail the Client's
         * confirmation response here. But matching failures must never be
         * silent: print the exact exception and booking id.
         */
        console.error(
          '[matching] immediate candidate selection failed',
          {
            bookingId,
            error:
              error instanceof Error
                ? {
                    name: error.name,
                    message: error.message,
                    stack: error.stack,
                  }
                : error,
          },
        );
      }

      return {
        success: true,
        message:
          'Your booking is confirmed. Caretake is searching for an available caretaker.',
        data: {
          bookingId,
          matching,
        },
      };
    }

    const cycleNumber =
      booking.matchingCycleNumber > 0
        ? booking.matchingCycleNumber
        : 1;

    const cycleStartedAt =
      booking.matchingCycleStartedAt ?? now;

    const expiresAt =
      new Date(now.getTime() + OFFER_SECONDS * 1000);

    const previousMax =
      await this.prisma.assignmentAttempt.aggregate({
        where: { bookingId },
        _max: { sequenceNumber: true },
      });

    const attempt = await this.prisma.$transaction(async (tx) => {
      const created = await tx.assignmentAttempt.create({
        data: {
          bookingId,
          caretakerId: reservation.caretakerId,
          sequenceNumber: (previousMax._max.sequenceNumber ?? 0) + 1,
          matchingRound: cycleNumber,
          status: AssignmentAttemptStatus.OFFERED,
          offeredAt: now,
          expiresAt,
          distanceMeters: this.snapshotNumber(
            booking.pricingSnapshot!.calculationDetails,
            'distanceMeters',
          ),
          matchingDetails: {
            algorithmVersion: 'matching-mvp1-distance-bands',
            distanceBand: this.snapshotString(
              booking.pricingSnapshot!.calculationDetails,
              'distanceBand',
            ),
          } as Prisma.InputJsonValue,
        },
      });

      await tx.caretakerReservation.update({
        where: { id: reservation.id },
        data: {
          assignmentAttemptId: created.id,
          expiresAt,
        },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.MATCHING,
          quoteConfirmedAt: now,
          quoteExpiresAt: null,
          matchingCycleStartedAt: cycleStartedAt,
          matchingCycleNumber: cycleNumber,
        },
      });

      return created;
    });

    await this.scheduleMatchingCycleTimeout(
      bookingId,
      cycleNumber,
      cycleStartedAt,
    );

    await this.matchingQueue.scheduleOfferTimeout(
      attempt.id,
      bookingId,
      expiresAt,
    );

    await this.notifyCaretakerAssignmentOffer(
      reservation.caretakerId,
      bookingId,
      attempt.id,
      expiresAt,
    );

    return {
      success: true,
      message: 'Your updated price is confirmed. Caretake is contacting the selected caretaker.',
      data: {
        bookingId,
        attemptId: attempt.id,
        offerExpiresAt: expiresAt,
        matchingCycleStartedAt: cycleStartedAt,
      },
    };
  }

  async processExpiredClientQuotes() {
    const expired = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.AWAITING_CLIENT_CONFIRMATION,
        quoteExpiresAt: { lte: new Date() },
      },
      select: { id: true },
      take: 100,
    });
    for (const item of expired) await this.expireClientQuote(item.id);
    return { success: true, processed: expired.length };
  }
  private async notifyCaretakerAssignmentOffer(
    caretakerId: string,
    bookingId: string,
    attemptId: string,
    expiresAt: Date,
  ) {
    try {
      const caretaker =
        await this.prisma.caretakerProfile.findUnique({
          where: {
            id: caretakerId,
          },
          select: {
            userId: true,
          },
        });

      if (!caretaker?.userId) {
        return;
      }

      /*
       * Idempotency: the same AssignmentAttempt must create at most one
       * actionable caretaker notification even if matching is retried.
       */
      const existing =
        await this.prisma.notification.findFirst({
          where: {
            userId: caretaker.userId,
            type:
              NotificationType.ASSIGNMENT_OFFER,
            referenceType:
              'ASSIGNMENT_ATTEMPT',
            referenceId:
              attemptId,
          },
          select: {
            id: true,
          },
        });

      if (existing) {
        return;
      }

      await this.notifications.create({
        userId:
          caretaker.userId,
        type:
          NotificationType.ASSIGNMENT_OFFER,
        title:
          'New care request',
        body:
          'A nearby care request is waiting for you. Open Caretake to review it before the offer expires.',
        referenceType:
          'ASSIGNMENT_ATTEMPT',
        referenceId:
          attemptId,
        actionRequired:
          true,
        sendPush:
          true,
        data: {
          bookingId,
          attemptId,
          offerExpiresAt:
            expiresAt.toISOString(),
          route:
            '/(caretaker)/caretake',
          action:
            'REVIEW_ASSIGNMENT_OFFER',
        },
      });
    } catch {
      /*
       * Matching is authoritative. Notification persistence/push is
       * best-effort and must never cancel a valid caretaker offer.
       */
    }
  }


  private async offerNextCandidate(
    bookingId: string,
    additionalExcludedCaretakerIds: string[] = [],
  ) {
    const now = new Date();
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { serviceLocation: true, pricingSnapshot: true, 
      contractSession: {
    select: {
    id: true,
    },
  },
},
    });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'We could not find this booking.' });
    if ([BookingStatus.CONFIRMED, BookingStatus.CANCELLED, BookingStatus.COMPLETED, BookingStatus.EXPIRED].some(status => status === booking.status)) {
      return { offered: false, reason: 'BOOKING_NO_LONGER_MATCHABLE' };
    }
    if (booking.status === BookingStatus.AWAITING_CLIENT_CONFIRMATION) {
      return { quoted: false, reason: 'CLIENT_QUOTE_ALREADY_PENDING' };
    }
    if (!booking.serviceLocation) throw new BadRequestException('Booking does not have a service location');

    if (
      booking.matchingCycleStartedAt &&
      now.getTime() -
        booking.matchingCycleStartedAt.getTime() >=
        CYCLE_SECONDS * 1000
    ) {
      await this.handleMatchingCycleTimeout(
        bookingId,
        booking.matchingCycleNumber ||
          1,
      );

      return {
        offered: false,
        stalled: true,
        reason:
          'MATCHING_CYCLE_EXPIRED',
        bookingId,
        actions: [
          'RETRY_SEARCH',
          'SCHEDULE_INSTEAD',
          'CANCEL_BOOKING',
        ],
      };
    }

    // Matching distance is calculated server-side from the exact stored care location.
    // Exact coordinates are never returned to an unassigned caretaker.
    const generalized = generalizeBookingLocation(
      booking.id, booking.serviceLocation.latitude, booking.serviceLocation.longitude,
    );
    const start = booking.requestedStartAt;
    const end = this.calculateScheduledEnd(start, booking.requestedDurationMinutes);
    const cycle = booking.matchingCycleNumber || 1;
    const attempts = await this.prisma.assignmentAttempt.findMany({
      where: { bookingId, matchingRound: cycle },
      select: { caretakerId: true, sequenceNumber: true, status: true },
    });
    if (attempts.some((a) => a.status === AssignmentAttemptStatus.OFFERED)) {
      return { offered: false, reason: 'ACTIVE_OFFER_ALREADY_EXISTS' };
    }
    const excluded = [
      ...new Set([
        ...attempts.map(
          (a) => a.caretakerId,
        ),
        ...additionalExcludedCaretakerIds,
      ]),
    ];

    for (let index = 0; index < BANDS.length; index++) {
      const band = BANDS[index];
      const candidates = await this.findEligibleCaretakers(
  booking.serviceType,
  start,
  end,
  booking.serviceLocation.latitude,
  booking.serviceLocation.longitude,
  band.min,
  band.max,
  excluded,
  booking.preferredCaretakerId,
  booking.contractSession?.id ?? null,
  booking.id,
);
      if (!candidates.length) continue;

      const candidate = candidates[0];
      const allowance = await this.distanceAllowanceService.quote(candidate.distanceMeters);
      if (!allowance.eligible) continue;

      const protectedAmount = this.getSnapshotClientTransportAmount(booking.pricingSnapshot);
      const needsRequote =
        Boolean(booking.quoteConfirmedAt) &&
        protectedAmount !== null &&
        allowance.clientTransportAmount > protectedAmount;

      if (needsRequote) {
        return this.prepareDistanceAllowanceQuoteForCaretaker(
          booking.id, candidate.id, start, end, index + 1,
          candidate.distanceMeters, candidate.matchingScore, allowance, true,
        );
      }

      return this.offerCandidateWithoutPriceIncrease(
        booking.id, candidate.id, start, end, index + 1,
        candidate.distanceMeters, candidate.matchingScore, allowance,
      );
    }

    await this.prisma.booking.update({ where: { id: bookingId }, data: { status: BookingStatus.MATCHING } });
    return { offered: false, reason: 'NO_ELIGIBLE_CANDIDATES', bookingId, maxDistanceKm: 15 };
  }

  private async findEligibleCaretakers(
  serviceType: ServiceType,
  scheduledStartAt: Date,
  scheduledEndAt: Date,
  jobLatitude: number,
  jobLongitude: number,
  minimumDistanceMeters: number,
  maximumDistanceMeters: number,
  excludeCaretakerIds: string[] = [],
  preferredCaretakerId?: string | null,
  originatingContractSessionId?: string | null,
  bookingId?: string,
) {
  const locationCutoff =
    new Date(
      Date.now() -
        30 * 60 * 1000,
    );

  const caretakers =
    await this.prisma.caretakerProfile.findMany({
      where: {
        operationalStatus:
          CaretakerStatus.ACTIVE,

        availabilityStatus:
          AvailabilityStatus.AVAILABLE,

        currentLatitude: {
          not: null,
        },

        currentLongitude: {
          not: null,
        },

        currentLocationAt: {
          gte: locationCutoff,
        },

        ...(excludeCaretakerIds.length
          ? {
              id: {
                notIn:
                  excludeCaretakerIds,
              },
            }
          : {}),

        user: {
          status:
            UserStatus.ACTIVE,

          deletedAt:
            null,
        },

        services: {
          some: {
            serviceType,
            active: true,
          },
        },
      },

      select: {
        id: true,
        publicCode: true,
        rating: true,
        totalRatings: true,
        totalJobs: true,
        completionRate: true,
        currentLatitude: true,
        currentLongitude: true,
        currentLocationAccuracy: true,
      },

      take: 100,
    });

  const eligible: Array<{
    id: string;
    publicCode: string;
    distanceMeters: number;
    matchingScore: number;
  }> = [];

  for (const ct of caretakers) {
    if (
      ct.currentLatitude === null ||
      ct.currentLongitude === null
    ) {
      continue;
    }

    if (
      ct.currentLocationAccuracy !== null &&
      ct.currentLocationAccuracy > 1000
    ) {
      continue;
    }

    const distanceMeters =
      Math.round(
        haversineDistanceMeters(
          jobLatitude,
          jobLongitude,
          ct.currentLatitude,
          ct.currentLongitude,
        ),
      );

    const inside =
      minimumDistanceMeters === 0
        ? distanceMeters >= 0 &&
          distanceMeters <=
            maximumDistanceMeters
        : distanceMeters >
            minimumDistanceMeters &&
          distanceMeters <=
            maximumDistanceMeters;

    if (!inside) {
      continue;
    }

    /*
     * Shared schedule authority:
     *
     * - active Booking assignments
     * - active matching reservations
     * - reserving ContractSessions
     *
     * For a materialized ContractSession Booking, exclude
     * that originating ContractSession so it does not
     * conflict with itself.
     */
    const scheduleConflict =
      await this.caretakerScheduleService.findConflict(
        ct.id,
        scheduledStartAt,
        scheduledEndAt,
        {
          excludeContractSessionId:
            originatingContractSessionId ??
            undefined,

          excludeBookingId:
            bookingId,

          includeReservations:
            true,
        },
      );

    if (scheduleConflict) {
      continue;
    }

    if (
      await this.isMatchingRestrictedForSettlement(
        ct.id,
      )
    ) {
      continue;
    }

    const proximity =
      100 *
      (1 -
        Math.min(
          Math.max(
            distanceMeters -
              minimumDistanceMeters,
            0,
          ) /
            Math.max(
              maximumDistanceMeters -
                minimumDistanceMeters,
              1,
            ),
          1,
        ));

    const completion =
      Math.max(
        0,
        Math.min(
          ct.completionRate,
          100,
        ),
      );

    const rating =
      ct.totalRatings > 0
        ? Math.max(
            0,
            Math.min(
              (ct.rating / 5) * 100,
              100,
            ),
          )
        : 70;

    const reliability =
      completion * 0.5 +
      rating * 0.5;

    const workload =
      ct.totalJobs < 10
        ? 100
        : ct.totalJobs < 50
          ? 80
          : 60;

    const matchingScore =
      proximity * 0.5 +
      reliability * 0.4 +
      workload * 0.1;

    eligible.push({
      id: ct.id,
      publicCode:
        ct.publicCode,

      distanceMeters,

      matchingScore:
        Number(
          matchingScore.toFixed(2),
        ),
    });
  }

  eligible.sort((a, b) => {
    /*
     * Contract continuity remains a ranking preference,
     * never an eligibility bypass.
     */
    if (preferredCaretakerId) {
      if (
        a.id === preferredCaretakerId &&
        b.id !== preferredCaretakerId
      ) {
        return -1;
      }

      if (
        b.id === preferredCaretakerId &&
        a.id !== preferredCaretakerId
      ) {
        return 1;
      }
    }

    return (
      b.matchingScore -
        a.matchingScore ||
      a.distanceMeters -
        b.distanceMeters
    );
  });

  return eligible;
}

  private async isMatchingRestrictedForSettlement(caretakerId: string) {
    const policy = await this.prisma.pricingPolicy.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { version: 'desc' },
      select: { financeSettlementRules: true },
    });
    const raw = (policy?.financeSettlementRules ?? {}) as Record<string, unknown>;
    if (raw.restrictMatchingWhenOverdue === false) return false;

    const thresholdAmount = Math.max(0, Number(raw.thresholdAmount ?? 50000));
    const gracePeriodDays = Math.max(0, Number(raw.gracePeriodDays ?? 2));
    const graceMs = gracePeriodDays * 24 * 60 * 60 * 1000;
    const rows = await this.prisma.commissionObligation.findMany({
      where: {
        caretakerId,
        status: { in: [CommissionStatus.DUE, CommissionStatus.OVERDUE] },
      },
      select: { amountDue: true, amountPaid: true, dueAt: true },
    });
    const now = Date.now();
    const overdue = rows.reduce((sum, row) => {
      if (row.dueAt.getTime() + graceMs >= now) return sum;
      return sum + Math.max(0, row.amountDue - row.amountPaid);
    }, 0);
    return overdue > 0 && overdue >= thresholdAmount;
  }


  private async offerCandidateWithoutPriceIncrease(
    bookingId: string,
    caretakerId: string,
    scheduledStartAt: Date,
    scheduledEndAt: Date,
    matchingBand: number,
    distanceMeters: number,
    matchingScore: number,
    allowance: {
      pricingPolicyId: string; pricingPolicyVersion: number; currency: string;
      clientTransportAmount: number; caretakeTransportSubsidy: number;
      caretakerTransportAllowance: number; distanceBand: string | null;
    },
  ) {
    if (!allowance.distanceBand) {
      throw new BadRequestException({
        code: 'DISTANCE_BAND_NOT_AVAILABLE',
        message: 'We could not calculate the caretaker distance band. Please retry the search.',
      });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + OFFER_SECONDS * 1000);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { pricingSnapshot: true },
    });
    if (!booking || !booking.pricingSnapshot) {
      throw new BadRequestException({
        code: 'QUOTE_NOT_AVAILABLE',
        message: 'The protected booking price is not available. Please retry the search.',
      });
    }

    const protectedTransport = this.getSnapshotClientTransportAmount(booking.pricingSnapshot);
    if (
      protectedTransport !== null &&
      allowance.clientTransportAmount > protectedTransport
    ) {
      throw new ConflictException({
        code: 'PRICE_CHANGED',
        message: 'The next available caretaker requires a higher transport amount. Review the updated price before continuing.',
      });
    }

    const careQuote = booking.contractId
      ? {
          pricingPolicyId: booking.pricingSnapshot.pricingPolicyId,
          policyVersion:
            Number((booking.pricingSnapshot.calculationDetails as Record<string, unknown> | null)?.pricingPolicyVersion ?? allowance.pricingPolicyVersion),
          calculationType: booking.pricingSnapshot.calculationType,
          currency: booking.pricingSnapshot.currency,
          baseAmount: booking.pricingSnapshot.baseAmount,
          adjustmentsAmount: booking.pricingSnapshot.adjustmentsAmount,
          finalAmount:
            Number((booking.pricingSnapshot.calculationDetails as Record<string, unknown> | null)?.careAmount ?? booking.pricingSnapshot.baseAmount + booking.pricingSnapshot.adjustmentsAmount),
          durationMinutes: booking.requestedDurationMinutes,
          billableMinutes: booking.requestedDurationMinutes,
          appliedHourlyRate: null,
          calculationDetails: {
            ...((booking.pricingSnapshot.calculationDetails as Record<string, unknown> | null) ?? {}),
            pricingKind: 'CONTRACT_SESSION',
          },
        }
      : await this.pricingService.getHourlyBookingQuote(
          booking.requestedDurationMinutes,
        );
    if (careQuote.pricingPolicyId !== allowance.pricingPolicyId) {
      throw new ConflictException({
        code: 'PRICE_CHANGED',
        message: 'Pricing changed while we were finding a caretaker. Please retry the search to review the updated price.',
      });
    }

    const previousMax = await this.prisma.assignmentAttempt.aggregate({
      where: { bookingId },
      _max: { sequenceNumber: true },
    });
    const cycleNumber = booking.matchingCycleNumber > 0
      ? booking.matchingCycleNumber
      : 1;

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.caretakerReservation.updateMany({
        where: { bookingId, status: ReservationStatus.ACTIVE },
        data: { status: ReservationStatus.RELEASED, releasedAt: now },
      });

      // Equal or cheaper replacement pricing is server-authoritative and can proceed
      // without another Client approval. A fresh snapshot records the actual CT
      // distance/allowance while guaranteeing the Client total does not increase.
      const snapshot = await this.pricingService.createSnapshotFromQuote(
        tx,
        careQuote,
        {
          clientTransportAmount: allowance.clientTransportAmount,
          caretakeTransportSubsidy: allowance.caretakeTransportSubsidy,
          caretakerTransportAllowance: allowance.caretakerTransportAllowance,
          distanceMeters,
          distanceBand: allowance.distanceBand!,
          pricingPolicyVersion: allowance.pricingPolicyVersion,
        },
      );

      if (snapshot.finalAmount > booking.pricingSnapshot!.finalAmount) {
        throw new ConflictException({
          code: 'PRICE_CHANGED',
          message: 'The next available caretaker requires a higher total price. Review the updated price before continuing.',
        });
      }

      const reservation = await tx.caretakerReservation.create({
        data: {
          bookingId,
          caretakerId,
          assignmentAttemptId: null,
          scheduledStartAt,
          scheduledEndAt,
          expiresAt,
          status: ReservationStatus.ACTIVE,
        },
      });
      const attempt = await tx.assignmentAttempt.create({
        data: {
          bookingId,
          caretakerId,
          sequenceNumber: (previousMax._max.sequenceNumber ?? 0) + 1,
          matchingRound: cycleNumber,
          status: AssignmentAttemptStatus.OFFERED,
          offeredAt: now,
          expiresAt,
          distanceMeters,
          matchingScore,
          matchingDetails: {
            algorithmVersion: 'matching-mvp1-distance-bands',
            matchingBand,
            distanceBand: allowance.distanceBand,
            clientPriceIncreased: false,
          } as Prisma.InputJsonValue,
        },
      });
      await tx.caretakerReservation.update({
        where: { id: reservation.id },
        data: { assignmentAttemptId: attempt.id },
      });
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.MATCHING,
          pricingSnapshotId: snapshot.id,
          quoteExpiresAt: null,
          // Preserve the fact that the Client already confirmed a protected quote.
          quoteConfirmedAt: booking.quoteConfirmedAt ?? now,
        },
      });
      return { attempt, snapshot };
    });

    await this.matchingQueue.scheduleOfferTimeout(
      result.attempt.id,
      bookingId,
      expiresAt,
    );

    await this.notifyCaretakerAssignmentOffer(
      caretakerId,
      bookingId,
      result.attempt.id,
      expiresAt,
    );

    return {
      success: true,
      offered: true,
      requoteRequired: false,
      data: {
        bookingId,
        attemptId: result.attempt.id,
        offerExpiresAt: expiresAt,
        clientTotalAmount: result.snapshot.finalAmount,
      },
    };
  }

  private async prepareDistanceAllowanceQuoteForCaretaker(
    bookingId: string,
    caretakerId: string,
    scheduledStartAt: Date,
    scheduledEndAt: Date,
    matchingBand: number,
    distanceMeters: number,
    matchingScore: number,
    allowance: {
      pricingPolicyId: string; pricingPolicyVersion: number; currency: string;
      clientTransportAmount: number; caretakeTransportSubsidy: number;
      caretakerTransportAllowance: number; distanceBand: string | null;
    },
    replacementPriceIncrease: boolean,
  ) {
    if (!allowance.distanceBand) throw new BadRequestException({
      code: 'DISTANCE_BAND_NOT_AVAILABLE',
      message: 'We could not calculate the caretaker distance band. Please retry the search.',
    });
    const now = new Date();
    const quoteExpiresAt = new Date(now.getTime() + 10 * 60 * 1000);
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, publicCode: true, status: true, requestedDurationMinutes: true },
    });
    if (!booking || (booking.status !== BookingStatus.SUBMITTED && booking.status !== BookingStatus.MATCHING)) {
      throw new BadRequestException('Booking is no longer available for matching');
    }
    const careQuote = await this.pricingService.getHourlyBookingQuote(booking.requestedDurationMinutes);
    if (careQuote.pricingPolicyId !== allowance.pricingPolicyId) {
      throw new BadRequestException({
        code: 'PRICE_CHANGED',
        message: 'Pricing changed while we were finding a caretaker. Please retry the search to review the updated price.',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.caretakerReservation.updateMany({
        where: { bookingId, status: ReservationStatus.ACTIVE },
        data: { status: ReservationStatus.RELEASED, releasedAt: now },
      });
      const snapshot = await this.pricingService.createSnapshotFromQuote(tx, careQuote, {
        clientTransportAmount: allowance.clientTransportAmount,
        caretakeTransportSubsidy: allowance.caretakeTransportSubsidy,
        caretakerTransportAllowance: allowance.caretakerTransportAllowance,
        distanceMeters,
        distanceBand: allowance.distanceBand!,
        pricingPolicyVersion: allowance.pricingPolicyVersion,
      });
      const reservation = await tx.caretakerReservation.create({
        data: {
          bookingId, caretakerId, assignmentAttemptId: null,
          scheduledStartAt, scheduledEndAt, expiresAt: quoteExpiresAt,
          status: ReservationStatus.ACTIVE,
        },
      });
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.AWAITING_CLIENT_CONFIRMATION,
          pricingSnapshotId: snapshot.id,
          quoteExpiresAt,
          quoteConfirmedAt: null,
        },
      });
      return { snapshot, reservation };
    });

    return {
      success: true, quoted: true, offered: false,
      reason: replacementPriceIncrease ? 'REPLACEMENT_PRICE_INCREASE' : undefined,
      data: {
        bookingId, bookingPublicCode: booking.publicCode, pricingSnapshotId: result.snapshot.id,
        currency: result.snapshot.currency, careAmount: careQuote.finalAmount,
        clientTransportAmount: allowance.clientTransportAmount,
        caretakeTransportSubsidy: allowance.caretakeTransportSubsidy,
        caretakerTransportAllowance: allowance.caretakerTransportAllowance,
        estimatedTotalAmount: result.snapshot.finalAmount,
        quoteExpiresAt, reservationId: result.reservation.id,
        matching: { matchingBand, distanceMeters, distanceBand: allowance.distanceBand, matchingScore,
          algorithmVersion: 'matching-mvp1-distance-bands' },
      },
    };
  }

  private async expireAttempt(attemptId: string) {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const attempt = await tx.assignmentAttempt.findUnique({
        where: { id: attemptId }, include: { reservation: true },
      });
      if (!attempt || attempt.status !== AssignmentAttemptStatus.OFFERED) return;
      await tx.assignmentAttempt.update({
        where: { id: attempt.id },
        data: { status: AssignmentAttemptStatus.TIMED_OUT, respondedAt: now },
      });
      if (attempt.reservation?.status === ReservationStatus.ACTIVE) {
        await tx.caretakerReservation.update({
          where: { id: attempt.reservation.id },
          data: { status: ReservationStatus.EXPIRED, releasedAt: now },
        });
      }
    });
  }

  private async expireClientQuote(bookingId: string) {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.caretakerReservation.updateMany({
        where: { bookingId, status: ReservationStatus.ACTIVE, assignmentAttemptId: null },
        data: { status: ReservationStatus.EXPIRED, releasedAt: now },
      });
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.MATCHING,
          pricingSnapshotId: null,
          quoteExpiresAt: null,
          quoteConfirmedAt: null,
        },
      });
    });
  }

  private getSnapshotClientTransportAmount(snapshot: {transportAmount:number; calculationDetails:Prisma.JsonValue|null} | null) {
    if (!snapshot) return null;
    return this.snapshotNumber(snapshot.calculationDetails, 'clientTransportAmount') ?? snapshot.transportAmount;
  }

  private snapshotNumber(value: Prisma.JsonValue | null, key: string): number | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const candidate = (value as Prisma.JsonObject)[key];
    return typeof candidate === 'number' && Number.isFinite(candidate) ? Math.round(candidate) : null;
  }

  private snapshotString(value: Prisma.JsonValue | null, key: string): string | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const candidate = (value as Prisma.JsonObject)[key];
    return typeof candidate === 'string' ? candidate : null;
  }

  private calculateScheduledEnd(start: Date, durationMinutes: number) {
    return new Date(start.getTime() + durationMinutes * 60_000);
  }

  private async getCaretakerForUser(userId: string) {
    const caretaker = await this.prisma.caretakerProfile.findUnique({ where: { userId } });
    if (!caretaker) throw new NotFoundException('Caretaker profile not found');
    return caretaker;
  }

  private generateSessionPublicCode() {
    return `SES-${randomBytes(4).toString('hex').toUpperCase()}`;
  }
}
