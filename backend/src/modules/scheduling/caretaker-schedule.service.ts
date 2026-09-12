import {
  ConflictException,
  Injectable,
} from '@nestjs/common';

import {
  AssignmentStatus,
  ContractSessionStatus,
  ReservationStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

export interface CaretakerScheduleCheckOptions {
  /**
   * Excludes the current ContractSession from conflicting
   * with itself.
   */
  excludeContractSessionId?: string;

  /**
   * Excludes an existing Booking's own assignment and
   * reservation from conflicting with itself.
   */
  excludeBookingId?: string;

  /**
   * When true or omitted, active booking reservations are
   * included in conflict checks.
   */
  includeReservations?: boolean;
}

export type CaretakerScheduleConflict =
  | {
      type: 'CONTRACT_SESSION';
      id: string;
      contractId: string;
    }
  | {
      type: 'BOOKING_ASSIGNMENT';
      id: string;
      bookingId: string;
    }
  | {
      type: 'BOOKING_RESERVATION';
      id: string;
      bookingId: string;
    };

@Injectable()
export class CaretakerScheduleService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async findConflict(
    caretakerId: string,
    startAt: Date,
    endAt: Date,
    options: CaretakerScheduleCheckOptions = {},
  ): Promise<CaretakerScheduleConflict | null> {
    this.assertValidInterval(
      startAt,
      endAt,
    );

    /*
     * ContractSession is the authoritative reservation for
     * contract care before Booking materialization.
     *
     * Half-open interval overlap:
     *
     * existingStart < proposedEnd
     * existingEnd   > proposedStart
     *
     * Example:
     *
     * existing: 08:00 -> 10:00
     * proposed: 10:00 -> 12:00
     *
     * No conflict.
     */
    const contractSessionConflict =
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

          scheduledStartAt: {
            lt:
              endAt,
          },

          scheduledEndAt: {
            gt:
              startAt,
          },

          ...(options.excludeContractSessionId
            ? {
                id: {
                  not:
                    options.excludeContractSessionId,
                },
              }
            : {}),
        },

        select: {
          id: true,
          contractId: true,
        },

        orderBy: {
          scheduledStartAt:
            'asc',
        },
      });

    if (contractSessionConflict) {
      return {
        type:
          'CONTRACT_SESSION',

        id:
          contractSessionConflict.id,

        contractId:
          contractSessionConflict.contractId,
      };
    }

    /*
     * Once a normal Booking or materialized ContractSession
     * has an ACTIVE CaretakerAssignment, that assignment also
     * reserves the exact care window.
     */
    const assignmentConflict =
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

          ...(options.excludeBookingId
            ? {
                bookingId: {
                  not:
                    options.excludeBookingId,
                },
              }
            : {}),
        },

        select: {
          id: true,
          bookingId: true,
        },

        orderBy: {
          scheduledStartAt:
            'asc',
        },
      });

    if (assignmentConflict) {
      return {
        type:
          'BOOKING_ASSIGNMENT',

        id:
          assignmentConflict.id,

        bookingId:
          assignmentConflict.bookingId,
      };
    }

    /*
     * Matching reservations prevent another booking from
     * claiming the caretaker while an offer is still active.
     *
     * A proposed relief caretaker is intentionally NOT checked
     * here because proposedReliefCaretakerId is not a confirmed
     * reservation. The current assigned caretaker remains
     * reserved until client relief approval.
     */
    if (
      options.includeReservations !== false
    ) {
      const now =
        new Date();

      const reservationConflict =
        await this.prisma.caretakerReservation.findFirst({
          where: {
            caretakerId,

            status:
              ReservationStatus.ACTIVE,

            expiresAt: {
              gt:
                now,
            },

            scheduledStartAt: {
              lt:
                endAt,
            },

            scheduledEndAt: {
              gt:
                startAt,
            },

            ...(options.excludeBookingId
              ? {
                  bookingId: {
                    not:
                      options.excludeBookingId,
                  },
                }
              : {}),
          },

          select: {
            id: true,
            bookingId: true,
          },

          orderBy: {
            scheduledStartAt:
              'asc',
          },
        });

      if (reservationConflict) {
        return {
          type:
            'BOOKING_RESERVATION',

          id:
            reservationConflict.id,

          bookingId:
            reservationConflict.bookingId,
        };
      }
    }

    return null;
  }

  async hasConflict(
    caretakerId: string,
    startAt: Date,
    endAt: Date,
    options: CaretakerScheduleCheckOptions = {},
  ): Promise<boolean> {
    const conflict =
      await this.findConflict(
        caretakerId,
        startAt,
        endAt,
        options,
      );

    return Boolean(
      conflict,
    );
  }

  async assertAvailable(
    caretakerId: string,
    startAt: Date,
    endAt: Date,
    options: CaretakerScheduleCheckOptions = {},
  ): Promise<void> {
    const conflict =
      await this.findConflict(
        caretakerId,
        startAt,
        endAt,
        options,
      );

    if (!conflict) {
      return;
    }

    throw new ConflictException({
      code:
        'CARETAKER_SCHEDULE_CONFLICT',

      message:
        'The caretaker is already committed to care during this time.',

      conflictType:
        conflict.type,
    });
  }

  private assertValidInterval(
    startAt: Date,
    endAt: Date,
  ): void {
    if (
      !(startAt instanceof Date) ||
      !(endAt instanceof Date) ||
      Number.isNaN(
        startAt.getTime(),
      ) ||
      Number.isNaN(
        endAt.getTime(),
      ) ||
      startAt >= endAt
    ) {
      throw new Error(
        'Invalid caretaker schedule interval',
      );
    }
  }
}