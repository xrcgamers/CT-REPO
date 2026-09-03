import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentAttemptStatus,
  AssignmentStatus,
  AssignmentType,
  AvailabilityStatus,
  BookingStatus,
  CaretakerStatus,
  Prisma,
  ReservationStatus,
  SessionActivityStatus,
  SessionCompletionMethod,
  SessionEventType,
  SessionStartMethod,
  SessionStatus,
  UserStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';
import { ManualAssignDto } from './dto/manual-assign.dto';
import { StaffReasonDto } from './dto/staff-reason.dto';

type Metadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class StaffOverridesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matching: MatchingService,
  ) {}

  async restartMatching(
    staffUserId: string,
    bookingId: string,
    dto: StaffReasonDto,
    metadata: Metadata,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        session: true,
        assignments: {
          where: { status: AssignmentStatus.ACTIVE },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.session || booking.assignments.length > 0) {
      throw new BadRequestException(
        'Confirmed/started booking cannot be restarted through matching',
      );
    }

    if (
  booking.status !== BookingStatus.SUBMITTED &&
  booking.status !== BookingStatus.MATCHING
) {
      throw new BadRequestException(
        `Matching cannot restart from ${booking.status}`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.assignmentAttempt.updateMany({
        where: {
          bookingId,
          status: AssignmentAttemptStatus.OFFERED,
        },
        data: {
          status: AssignmentAttemptStatus.CANCELLED,
          respondedAt: new Date(),
        },
      });

      await tx.caretakerReservation.updateMany({
        where: {
          bookingId,
          status: ReservationStatus.ACTIVE,
        },
        data: {
          status: ReservationStatus.RELEASED,
          releasedAt: new Date(),
        },
      });

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.SUBMITTED },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'BOOKING_MATCHING_RESTARTED',
          entityType: 'Booking',
          entityId: bookingId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            status: booking.status,
          } as Prisma.InputJsonValue,
          afterValues: {
            status: BookingStatus.SUBMITTED,
          } as Prisma.InputJsonValue,
        },
      });
    });

    return this.matching.startMatching(bookingId);
  }

  async manualAssign(
    staffUserId: string,
    bookingId: string,
    dto: ManualAssignDto,
    metadata: Metadata,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        activities: {
          where: { removedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
        session: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (
  booking.status !== BookingStatus.SUBMITTED &&
  booking.status !== BookingStatus.MATCHING
) {
      throw new BadRequestException(
        `Manual assignment is not allowed from ${booking.status}`,
      );
    }

    if (booking.session) {
      throw new BadRequestException(
        'Booking already has a session',
      );
    }

    const caretaker = await this.prisma.caretakerProfile.findUnique({
      where: { id: dto.caretakerId },
      include: {
        user: true,
        services: true,
      },
    });

    if (!caretaker) {
      throw new NotFoundException('Caretaker not found');
    }

    if (
      caretaker.user.status !== UserStatus.ACTIVE ||
      caretaker.operationalStatus !== CaretakerStatus.ACTIVE ||
      (
    caretaker.availabilityStatus !== AvailabilityStatus.AVAILABLE &&
    caretaker.availabilityStatus !==
      AvailabilityStatus.TEMPORARILY_UNAVAILABLE
  )
    ) {
      throw new BadRequestException(
        'Caretaker is not operationally eligible for assignment',
      );
    }

    const approvedService = caretaker.services.find(
      (service) =>
        service.serviceType === booking.serviceType &&
        service.active,
    );

    if (!approvedService) {
      throw new BadRequestException(
        'Caretaker is not approved for this service',
      );
    }

    const scheduledStartAt = booking.requestedStartAt;
    const scheduledEndAt = new Date(
      scheduledStartAt.getTime() +
        booking.requestedDurationMinutes * 60_000,
    );

    const result = await this.prisma.$transaction(
      async (tx) => {
        const activeBookingAssignment =
          await tx.caretakerAssignment.findFirst({
            where: {
              bookingId,
              status: AssignmentStatus.ACTIVE,
            },
          });

        if (activeBookingAssignment) {
          throw new BadRequestException(
            'Booking already has an active caretaker assignment',
          );
        }

        const conflict =
          await tx.caretakerAssignment.findFirst({
            where: {
              caretakerId: caretaker.id,
              status: AssignmentStatus.ACTIVE,
              scheduledStartAt: { lt: scheduledEndAt },
              scheduledEndAt: { gt: scheduledStartAt },
            },
          });

        if (conflict) {
          throw new BadRequestException(
            'Caretaker has another assignment during this time',
          );
        }

        const reservationConflict =
          await tx.caretakerReservation.findFirst({
            where: {
              caretakerId: caretaker.id,
              status: ReservationStatus.ACTIVE,
              expiresAt: { gt: new Date() },
              scheduledStartAt: { lt: scheduledEndAt },
              scheduledEndAt: { gt: scheduledStartAt },
            },
          });

        if (reservationConflict) {
          throw new BadRequestException(
            'Caretaker has an active reservation during this time',
          );
        }

        const assignment =
          await tx.caretakerAssignment.create({
            data: {
              bookingId,
              caretakerId: caretaker.id,
              type: AssignmentType.MANUAL,
              status: AssignmentStatus.ACTIVE,
              scheduledStartAt,
              scheduledEndAt,
              assignedByStaffId: staffUserId,
              notes: dto.reason,
            },
          });

        const session = await tx.session.create({
          data: {
            publicCode: this.sessionPublicCode(),
            bookingId,
            clientId: booking.clientId,
            caretakerId: caretaker.id,
            status: SessionStatus.UPCOMING,
            scheduledStartAt,
            scheduledEndAt,
            activities: {
              create: booking.activities.map((activity) => ({
                sourceBookingActivityId: activity.id,
                title: activity.title,
                description: activity.description,
                createdById: activity.createdById,
                status: SessionActivityStatus.PENDING,
              })),
            },
          },
          include: {
            activities: true,
          },
        });

        await tx.assignmentAttempt.updateMany({
          where: {
            bookingId,
            status: AssignmentAttemptStatus.OFFERED,
          },
          data: {
            status: AssignmentAttemptStatus.CANCELLED,
            respondedAt: new Date(),
          },
        });

        await tx.caretakerReservation.updateMany({
          where: {
            bookingId,
            status: ReservationStatus.ACTIVE,
          },
          data: {
            status: ReservationStatus.RELEASED,
            releasedAt: new Date(),
          },
        });

        await tx.booking.update({
          where: { id: bookingId },
          data: {
            status: BookingStatus.CONFIRMED,
            confirmedAt: new Date(),
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: staffUserId,
            action: 'BOOKING_MANUAL_CT_ASSIGNED',
            entityType: 'Booking',
            entityId: bookingId,
            reason: dto.reason,
            ipAddress: metadata.ipAddress,
            userAgent: metadata.userAgent,
            afterValues: {
              caretakerId: caretaker.id,
              assignmentId: assignment.id,
              sessionId: session.id,
            } as Prisma.InputJsonValue,
          },
        });

        return { assignment, session };
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      },
    );

    return {
      success: true,
      data: result,
    };
  }

  async cancelBooking(
    staffUserId: string,
    bookingId: string,
    dto: StaffReasonDto,
    metadata: Metadata,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        session: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (
  booking.status === BookingStatus.COMPLETED ||
  booking.status === BookingStatus.CANCELLED ||
  booking.status === BookingStatus.EXPIRED
) {
      throw new BadRequestException(
        `Booking cannot be cancelled from ${booking.status}`,
      );
    }

    if (
  booking.session &&
  (
    booking.session.status === SessionStatus.IN_PROGRESS ||
    booking.session.status === SessionStatus.COMPLETION_REQUESTED ||
    booking.session.status === SessionStatus.COMPLETED ||
    booking.session.status === SessionStatus.COMPLETED_AUTO
  )
) {
      throw new BadRequestException(
        'Started/completed sessions must use a session-specific intervention',
      );
    }

    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.assignmentAttempt.updateMany({
        where: {
          bookingId,
          status: AssignmentAttemptStatus.OFFERED,
        },
        data: {
          status: AssignmentAttemptStatus.CANCELLED,
          respondedAt: now,
        },
      });

      await tx.caretakerReservation.updateMany({
        where: {
          bookingId,
          status: ReservationStatus.ACTIVE,
        },
        data: {
          status: ReservationStatus.RELEASED,
          releasedAt: now,
        },
      });

      await tx.caretakerAssignment.updateMany({
        where: {
          bookingId,
          status: AssignmentStatus.ACTIVE,
        },
        data: {
          status: AssignmentStatus.CANCELLED,
        },
      });

      if (booking.session) {
        await tx.session.update({
          where: { id: booking.session.id },
          data: {
            status: SessionStatus.CANCELLED,
            completedAt: now,
          },
        });

        await tx.sessionEvent.create({
          data: {
            sessionId: booking.session.id,
            type: SessionEventType.STAFF_OVERRIDE,
            actorId: staffUserId,
            occurredAt: now,
            metadata: {
              action: 'booking_cancelled',
              reason: dto.reason,
            } as Prisma.InputJsonValue,
          },
        });
      }

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancellationReason: dto.reason,
          cancelledById: staffUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'BOOKING_CANCELLED_BY_STAFF',
          entityType: 'Booking',
          entityId: bookingId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            status: booking.status,
          } as Prisma.InputJsonValue,
          afterValues: {
            status: BookingStatus.CANCELLED,
          } as Prisma.InputJsonValue,
        },
      });
    });

    return { success: true };
  }

  async startSessionOverride(
    staffUserId: string,
    sessionId: string,
    dto: StaffReasonDto,
    metadata: Metadata,
  ) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        booking: true,
        caretaker: true,
      },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (
  session.status !== SessionStatus.UPCOMING &&
  session.status !== SessionStatus.CT_EN_ROUTE &&
  session.status !== SessionStatus.CT_ARRIVED
) {
      throw new BadRequestException(
        `Session cannot be staff-started from ${session.status}`,
      );
    }

    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.session.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.IN_PROGRESS,
          startedAt: now,
          startMethod: SessionStartMethod.STAFF_OVERRIDE,
        },
      });

      await tx.booking.update({
        where: { id: session.bookingId },
        data: {
          status: BookingStatus.IN_PROGRESS,
        },
      });

      await tx.caretakerProfile.update({
        where: { id: session.caretakerId },
        data: {
          operationalStatus: CaretakerStatus.ON_JOB,
          availabilityStatus: AvailabilityStatus.ON_JOB,
        },
      });

      await tx.sessionEvent.create({
        data: {
          sessionId,
          type: SessionEventType.STAFF_OVERRIDE,
          actorId: staffUserId,
          occurredAt: now,
          metadata: {
            action: 'session_started',
            reason: dto.reason,
          } as Prisma.InputJsonValue,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'SESSION_STARTED_BY_STAFF_OVERRIDE',
          entityType: 'Session',
          entityId: sessionId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            status: session.status,
          } as Prisma.InputJsonValue,
          afterValues: {
            status: row.status,
            startedAt: now.toISOString(),
          } as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    return { success: true, data: updated };
  }

  async completeSessionOverride(
    staffUserId: string,
    sessionId: string,
    dto: StaffReasonDto,
    metadata: Metadata,
  ) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        caretaker: true,
      },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (
  (
    session.status !== SessionStatus.IN_PROGRESS &&
    session.status !== SessionStatus.COMPLETION_REQUESTED
  ) ||
  !session.startedAt
) {
      throw new BadRequestException(
        `Session cannot be staff-completed from ${session.status}`,
      );
    }

    const now = new Date();
    const finishAt = session.finishRequestedAt ?? now;
    const workedSeconds = Math.max(
      0,
      Math.floor(
        (finishAt.getTime() - session.startedAt.getTime()) / 1000,
      ),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.session.update({
        where: { id: sessionId },
        data: {
          status: SessionStatus.COMPLETED,
          finishRequestedAt: finishAt,
          completedAt: now,
          completionMethod:
            SessionCompletionMethod.STAFF_OVERRIDE,
          actualWorkedSeconds: workedSeconds,
        },
      });

      await tx.booking.update({
        where: { id: session.bookingId },
        data: {
          status: BookingStatus.COMPLETED,
        },
      });

      await tx.caretakerAssignment.updateMany({
        where: {
          bookingId: session.bookingId,
          status: AssignmentStatus.ACTIVE,
        },
        data: {
          status: AssignmentStatus.COMPLETED,
        },
      });

      await tx.caretakerProfile.update({
        where: { id: session.caretakerId },
        data: {
          operationalStatus: CaretakerStatus.ACTIVE,
          availabilityStatus: AvailabilityStatus.AVAILABLE,
          totalJobs: { increment: 1 },
          totalHours: {
            increment: Math.floor(workedSeconds / 3600),
          },
        },
      });

      await tx.sessionEvent.create({
        data: {
          sessionId,
          type: SessionEventType.STAFF_OVERRIDE,
          actorId: staffUserId,
          occurredAt: now,
          metadata: {
            action: 'session_completed',
            reason: dto.reason,
            actualWorkedSeconds: workedSeconds,
          } as Prisma.InputJsonValue,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'SESSION_COMPLETED_BY_STAFF_OVERRIDE',
          entityType: 'Session',
          entityId: sessionId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            status: session.status,
          } as Prisma.InputJsonValue,
          afterValues: {
            status: row.status,
            completionMethod:
              SessionCompletionMethod.STAFF_OVERRIDE,
            actualWorkedSeconds: workedSeconds,
          } as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    return { success: true, data: updated };
  }

  private sessionPublicCode() {
    return `SES-${randomBytes(5)
      .toString('hex')
      .toUpperCase()}`;
  }
}
