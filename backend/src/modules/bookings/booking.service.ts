// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_PRICING_BACKBONE_V2_1
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AssignmentStatus,
  AssignmentAttemptStatus,
  BookingActivitySource,
  BookingMode,
  BookingStatus,
  ContractSessionStatus,
  ContractFailureReason,
  SessionStatus,
  ReservationStatus,
  ServiceType,
} from '@prisma/client';

import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { CareCircleAuthorizationService } from '../care-circle/care-circle-authorization.service';
import { CareCircleNotificationService } from '../care-circle/care-circle-notification.service';
import { MatchingService } from '../matching/matching.service';
import { ActivityPolicyService } from '../activities/activity-policy.service';
import { PricingService } from '../pricing/pricing.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ScheduleInsteadDto } from './dto/schedule-instead.dto';
import { UpdateScheduledBookingDto } from './dto/update-scheduled-booking.dto';

@Injectable()
export class BookingService {
  constructor(
  private readonly prisma: PrismaService,
  private readonly matchingService: MatchingService,
  private readonly activityPolicyService: ActivityPolicyService,
  private readonly pricingService: PricingService,
  private readonly careCircleAuthorization: CareCircleAuthorizationService,
    private readonly careCircleNotifications:
      CareCircleNotificationService,
) {}

  private async validateWorkspaceDuration(
    serviceType: ServiceType,
    requestedDurationMinutes: number,
  ) {
    const servicePolicy =
      await this.prisma.pricingServicePolicy.findFirst({
        where: {
          serviceType,
          active: true,
          pricingPolicy: {
            status: 'ACTIVE' as any,
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
      });

    if (!servicePolicy) {
      throw new BadRequestException({
        code: 'SERVICE_PRICING_NOT_AVAILABLE',
        message: 'Current service rules are unavailable. Please refresh and try again.',
      });
    }

    const increment =
      servicePolicy.durationIncrementMinutes;

    if (
      increment != null &&
      increment > 0 &&
      requestedDurationMinutes % increment !== 0
    ) {
      throw new BadRequestException({
        code: 'DURATION_INCREMENT_INVALID',
        message: `Choose care time in ${increment}-minute increments.`,
      });
    }

    const minimum =
      servicePolicy.minimumDurationMinutes;

    if (
      minimum != null &&
      requestedDurationMinutes < minimum
    ) {
      throw new BadRequestException({
        code: 'DURATION_TOO_SHORT',
        message: `Choose at least ${minimum} minutes for this service.`,
      });
    }
  }

  private async validatePreferredCaretaker(
    preferredCaretakerId: string | undefined,
    serviceType: ServiceType,
  ) {
    if (!preferredCaretakerId) {
      return null;
    }

    const caretaker =
      await this.prisma.caretakerProfile.findFirst({
        where: {
          id: preferredCaretakerId,
          operationalStatus: 'ACTIVE' as any,
          user: {
            status: 'ACTIVE' as any,
            deletedAt: null,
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
        },
      });

    if (!caretaker) {
      throw new BadRequestException({
        code: 'PREFERRED_CARETAKER_NOT_AVAILABLE',
        message:
          'That caretaker is not currently available for this type of care. Choose another caretaker or let CareTake match you automatically.',
      });
    }

    return caretaker.id;
  }

  async createBooking(
    userId: string,
    dto: CreateBookingDto,
  ) {
    await this.assertClientCanBook(userId);

    const serviceLocation =
      await this.prisma.serviceLocation.findUnique({
        where: {
          id: dto.serviceLocationId,
        },
      });

    if (!serviceLocation) {
      throw new NotFoundException(
        { code: 'LOCATION_NOT_FOUND', message: 'We could not find this care location. Please confirm the location again.' },
      );
    }

    if (serviceLocation.ownerId !== userId) {
      throw new ForbiddenException(
        { code: 'LOCATION_NOT_AVAILABLE', message: 'This care location is not available for your account. Please choose another location.' },
      );
    }

    if (
      dto.serviceType !== ServiceType.HOME_CARE
    ) {
      if (!dto.careRecipientId) {
        throw new BadRequestException(
          { code: 'CARE_RECIPIENT_REQUIRED', message: 'Please enter the name of the person receiving care.' },
        );
      }

      await this.careCircleAuthorization.requireRecipientAccess(
        userId,
        dto.careRecipientId,
      );
    }

    if (
      dto.serviceType === ServiceType.HOME_CARE &&
      dto.careRecipientId
    ) {
      await this.careCircleAuthorization.requireRecipientAccess(
        userId,
        dto.careRecipientId,
      );

      const recipient =
        await this.prisma.careRecipient.findFirst({
          where: {
            id: dto.careRecipientId,
            isActive: true,
            deletedAt: null,
          },
          select: {
            id: true,
          },
        });

      if (!recipient) {
        throw new BadRequestException(
          { code: 'CARE_RECIPIENT_NOT_AVAILABLE', message: 'This care recipient is no longer available. Please enter the recipient again.' },
        );
      }
    }

    const requestedStartAt =
      this.resolveRequestedStartTime(
        dto.bookingMode,
        dto.requestedStartAt,
      );

    const requestedDurationMinutes =
      Math.round(
        dto.requestedDurationHours * 60,
      );

    await this.validateWorkspaceDuration(
      dto.serviceType,
      requestedDurationMinutes,
    );

    const publicCode =
      await this.generateBookingPublicCode();

    const activityNames = [
      ...new Set(
        (dto.activityNames ?? [])
          .map((name) => name.trim())
          .filter((name) => name.length > 0),
      ),
    ];

    
    /*
     * MVP1 Step 5 — protected base quote.
     *
     * The Client reviews the care price before matching begins.
     * Caretaker distance is not known yet, so the initial protected
     * snapshot has a zero Client transport charge. Matching replaces
     * it with the authoritative DISTANCE_ALLOWANCE_V1 snapshot once
     * an eligible caretaker and distance are known. Any increase to
     * the Client total requires explicit Client approval before the
     * caretaker is alerted.
     */
    const careQuote =
      await this.pricingService.getBookingQuote({
        serviceType: dto.serviceType,
        durationMinutes: requestedDurationMinutes,
        activityNames,
        recipientCount:
          dto.careRecipientId ? 1 : 0,
        bookingMode: dto.bookingMode,
        requestedStartAt:
          requestedStartAt.toISOString(),
      });

    const validatedPreferredCaretakerId =
      await this.validatePreferredCaretaker(
        dto.preferredCaretakerId,
        dto.serviceType,
      );

    const booking =
      await this.prisma.$transaction(
        async (tx) => {
          const created =
            await tx.booking.create({
              data: {
                publicCode,

                clientId: userId,

                serviceType:
                  dto.serviceType,

                bookingMode:
                  dto.bookingMode,

                // Client preference only affects ranking order.
                // It never bypasses matching eligibility or atomic assignment.
                matchingPreference: 'AUTOMATIC' as any,
                transportPreference: 'BEST_AVAILABLE' as any,
                preferredCaretakerId:
                  validatedPreferredCaretakerId,

                careRecipientId:
                  dto.careRecipientId,

                requestedStartAt,

                requestedDurationMinutes,

                serviceLocationId:
                  dto.serviceLocationId,

                specialInstructions:
                  dto.notes?.trim(),

                carePlanSnapshotJson:
                  dto.carePlanSnapshot
                    ? (dto.carePlanSnapshot as any)
                    : undefined,

                status:
                  BookingStatus.SUBMITTED,
              },
            });

          const pricingSnapshot =
            await this.pricingService.createSnapshotFromQuote(
              tx,
              careQuote,
              0,
            );

          await tx.booking.update({
            where: {
              id: created.id,
            },
            data: {
              pricingSnapshotId: pricingSnapshot.id,
              status: BookingStatus.AWAITING_CLIENT_CONFIRMATION,
              quoteExpiresAt: null,
              quoteConfirmedAt: null,
            },
          });

          if (activityNames.length > 0) {
            await tx.bookingActivity.createMany({
              data: activityNames.map(
                (title, index) => ({
                  bookingId: created.id,
                  title,

                  source:
                    BookingActivitySource.CUSTOM,

                  sortOrder: index,
                  createdById: userId,
                }),
              ),
            });
          }

          return tx.booking.findUnique({
            where: {
              id: created.id,
            },

            include: {
              activities: {
                where: {
                  removedAt: null,
                },

                orderBy: {
                  sortOrder: 'asc',
                },
              },

              serviceLocation: true,
              pricingSnapshot: true,

              careRecipient: true,

              preferredCaretaker: {
                select: {
                  id: true,
                  publicCode: true,
                },
              },
            },
          });
        },
      );

    if (!booking) {
      throw new NotFoundException(
        { code: 'BOOKING_CREATE_FAILED', message: 'We could not create this booking. Please review the details and try again.' },
      );
    }

    if (!booking.pricingSnapshot) {
      throw new BadRequestException({
        code: 'QUOTE_NOT_AVAILABLE',
        message:
          'We could not prepare a price for this booking. Please try again.',
      });
    }

    return {
      success: true,
      message:
        'Your price is ready. Review the estimated total before confirming your booking.',
      data: {
        booking,
        quote: {
          pricingSnapshotId: booking.pricingSnapshot.id,
          currency: booking.pricingSnapshot.currency,
          careAmount: careQuote.finalAmount,
          clientTransportAmount: 0,
          estimatedTotalAmount: booking.pricingSnapshot.finalAmount,
          transportPending: true,
        },
      },
    };
  }

  async requoteBooking(
    userId: string,
    bookingId: string,
    dto: CreateBookingDto,
  ) {
    await this.careCircleAuthorization.requireBookingAccess(
      userId,
      bookingId,
    );

    const existing = await this.prisma.booking.findFirst({
      where: { id: bookingId },
      include: {
        assignments: {
          where: { status: AssignmentStatus.ACTIVE },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }

    if (
      existing.quoteConfirmedAt ||
      existing.assignments.length > 0 ||
      ![
        BookingStatus.SUBMITTED,
        BookingStatus.MATCHING,
        BookingStatus.AWAITING_CLIENT_CONFIRMATION,
      ].some(status => status === existing.status)
    ) {
      throw new BadRequestException({
        code: 'QUOTE_EDIT_LOCKED',
        message: 'This booking can no longer be edited because its price has already been confirmed or a caretaker has been matched.',
      });
    }

    const serviceLocation = await this.prisma.serviceLocation.findUnique({
      where: { id: dto.serviceLocationId },
    });
    if (!serviceLocation || serviceLocation.ownerId !== userId) {
      throw new BadRequestException({
        code: 'LOCATION_NOT_AVAILABLE',
        message: 'This care location is not available for your account. Please confirm the location again.',
      });
    }
    if (dto.careRecipientId) {
      await this.careCircleAuthorization.requireRecipientAccess(
        userId,
        dto.careRecipientId,
      );
    } else if (dto.serviceType !== ServiceType.HOME_CARE) {
      throw new BadRequestException({
        code: 'CARE_RECIPIENT_REQUIRED',
        message: 'Please enter the name of the person receiving care.',
      });
    }

    const validatedPreferredCaretakerId =
      await this.validatePreferredCaretaker(
        dto.preferredCaretakerId,
        dto.serviceType,
      );

    const requestedStartAt = this.resolveRequestedStartTime(
      dto.bookingMode,
      dto.requestedStartAt,
    );
    const requestedDurationMinutes =
      Math.round(
        dto.requestedDurationHours * 60,
      );

    await this.validateWorkspaceDuration(
      dto.serviceType,
      requestedDurationMinutes,
    );

    const validatedActivities =
      await this.activityPolicyService.validateBookingActivities(
        dto.serviceType,
        [...new Set(
          (dto.activityNames ?? [])
            .map((name) => name.trim())
            .filter(Boolean),
        )],
      );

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
      await tx.bookingActivity.updateMany({
        where: { bookingId, removedAt: null },
        data: { removedAt: now },
      });

      if (validatedActivities.length > 0) {
        await tx.bookingActivity.createMany({
          data: validatedActivities.map((activity, index) => ({
            bookingId,
            title: String(activity.title),
            source: activity.source,
            sortOrder: index,
            createdById: userId,
          })),
        });
      }

      await tx.booking.update({
        where: { id: bookingId },
        data: {
          serviceType: dto.serviceType,
          bookingMode: dto.bookingMode,
          careRecipientId: dto.careRecipientId,
          requestedStartAt,
          requestedDurationMinutes,
          serviceLocationId: dto.serviceLocationId,
          preferredCaretakerId:
            validatedPreferredCaretakerId,
          specialInstructions: dto.notes?.trim() || null,
          carePlanSnapshotJson:
            dto.carePlanSnapshot
              ? (dto.carePlanSnapshot as any)
              : null,
          status: BookingStatus.SUBMITTED,
          pricingSnapshotId: null,
          quoteExpiresAt: null,
          quoteConfirmedAt: null,
          matchingCycleStartedAt: null,
        },
      });
    });

    const matching = await this.matchingService.startMatching(bookingId);
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId },
      include: {
        careRecipient: true,
        serviceLocation: true,
        pricingSnapshot: true,
        activities: {
          where: { removedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!booking?.pricingSnapshot) {
      throw new BadRequestException({
        code: 'QUOTE_NOT_AVAILABLE',
        message: 'We could not prepare an updated price for this booking. Please retry the search.',
      });
    }

    return {
      success: true,
      message: 'Your booking details were updated. Review the new price before confirming.',
      data: { booking, matching },
    };
  }

  async listMyBookings(userId: string) {
    const bookings =
      await this.prisma.booking.findMany({
        where: {
          ...this.careCircleAuthorization.bookingAccessWhere(userId),
        },

        include: {
          careRecipient: true,
          serviceLocation: true,
          pricingSnapshot: true,

          activities: {
            where: {
              removedAt: null,
            },

            orderBy: {
              sortOrder: 'asc',
            },
          },

          preferredCaretaker: {
            select: {
              id: true,
              publicCode: true,
            },
          },

          assignments: {
            orderBy: {
              createdAt: 'desc',
            },

            take: 1,
          },

          session: {
            select: {
              id: true,
              publicCode: true,
              status: true,
              scheduledStartAt: true,
              startedAt: true,
              completedAt: true,
            },
          },
        },

        orderBy: {
          createdAt: 'desc',
        },
      });

    return {
      success: true,
      data: bookings,
    };
  }

  async getBooking(
    userId: string,
    bookingId: string,
  ) {
    await this.careCircleAuthorization.requireBookingAccess(
      userId,
      bookingId,
    );

    const booking =
      await this.prisma.booking.findFirst({
        where: {
          id: bookingId,
        },

        include: {
          careRecipient: true,
          serviceLocation: true,
          pricingSnapshot: true,

          activities: {
            where: {
              removedAt: null,
            },

            orderBy: {
              sortOrder: 'asc',
            },
          },

          preferredCaretaker: {
            select: {
              id: true,
              publicCode: true,
            },
          },

          assignmentAttempts: {
            orderBy: {
              sequenceNumber: 'asc',
            },
          },

          assignments: {
            orderBy: {
              assignedAt: 'desc',
            },
          },

          session: true,
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    const safeAssignments = await Promise.all(
      booking.assignments.map(async (assignment) => {
        const caretaker = await this.prisma.caretakerProfile.findUnique({
          where: { id: assignment.caretakerId },
          select: {
            id: true,
            publicCode: true,
            operationalStatus: true,
            rating: true,
            user: {
              select: {
                firstName: true,
                lastName: true,
                profilePhoto: true,
              },
            },
          },
        });

        return {
          id: assignment.id,
          status: assignment.status,
          assignedAt: assignment.assignedAt,
          caretaker: caretaker
            ? {
                id: caretaker.id,
                publicCode: caretaker.publicCode,
                verified: caretaker.operationalStatus === 'ACTIVE',
                averageRating: caretaker.rating,
                firstName: caretaker.user.firstName,
                lastInitial: caretaker.user.lastName
                  ? `${caretaker.user.lastName.slice(0, 1).toUpperCase()}.`
                  : null,
                profilePhoto: caretaker.user.profilePhoto,
              }
            : null,
        };
      }),
    );

    const {
      assignmentAttempts: _hiddenAttempts,
      preferredCaretaker: _hiddenPreferredCaretaker,
      assignments: _rawAssignments,
      ...safeBooking
    } = booking;

    return {
      success: true,
      data: {
        ...safeBooking,
        assignments: safeAssignments,
      },
    };
  }

  async getCaretakerCallAction(
    userId: string,
    bookingId: string,
  ) {
    await this.careCircleAuthorization.requireBookingAccess(
      userId,
      bookingId,
    );

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
      },
      select: {
        id: true,
        status: true,
        assignments: {
          where: {
            status: AssignmentStatus.ACTIVE,
          },
          take: 1,
          select: {
            caretaker: {
              select: {
                user: {
                  select: {
                    phone: true,
                  },
                },
              },
            },
          },
        },
        session: {
          select: {
            status: true,
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }

    const allowedSessionStatuses = new Set<SessionStatus>([
      SessionStatus.UPCOMING,
      SessionStatus.CT_EN_ROUTE,
      SessionStatus.CT_ARRIVED,
      SessionStatus.IN_PROGRESS,
      SessionStatus.COMPLETION_REQUESTED,
      SessionStatus.COMPLETION_CONFIRMED,
    ]);

    if (
      !booking.session ||
      !allowedSessionStatuses.has(booking.session.status)
    ) {
      throw new ForbiddenException({
        code: 'CARETAKER_CALL_NOT_AVAILABLE',
        message: 'Calling is available only while this care session is active.',
      });
    }

    const phone = booking.assignments[0]?.caretaker?.user?.phone?.trim();

    if (!phone) {
      throw new BadRequestException({
        code: 'CARETAKER_PHONE_NOT_AVAILABLE',
        message: 'The caretaker’s phone number is not available right now. Please try again shortly.',
      });
    }

    return {
      success: true,
      data: {
        dialUri: `tel:${phone}`,
      },
    };
  }

  private async assertClientCanBook(
    userId: string,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id: userId,
        },

        select: {
          id: true,
          phone: true,
          phoneVerified: true,

          clientProfile: {
            select: {
              id: true,
            },
          },
        },
      });

    if (!user || !user.clientProfile) {
      throw new ForbiddenException(
        'Client account is required',
      );
    }

    if (!user.phone) {
      throw new BadRequestException(
        'A phone number is required before booking',
      );
    }

    if (!user.phoneVerified) {
      throw new BadRequestException(
        'Verify your phone number before booking',
      );
    }
  }

  private resolveRequestedStartTime(
    bookingMode: BookingMode,
    requestedStartAt?: string,
  ) {
    const now = new Date();

    if (bookingMode === BookingMode.NOW) {
      return now;
    }

    if (!requestedStartAt) {
      throw new BadRequestException(
        'requestedStartAt is required for SOON and SCHEDULED bookings',
      );
    }

    const requested =
      new Date(requestedStartAt);

    if (
      Number.isNaN(requested.getTime()) ||
      requested.getTime() <= now.getTime()
    ) {
      throw new BadRequestException(
        'requestedStartAt must be in the future',
      );
    }

    const twoHoursMs =
      2 * 60 * 60 * 1000;

    const differenceMs =
      requested.getTime() -
      now.getTime();

    if (
      bookingMode === BookingMode.SOON &&
      differenceMs > twoHoursMs
    ) {
      throw new BadRequestException(
        'SOON bookings must start within 2 hours',
      );
    }

    if (
      bookingMode ===
        BookingMode.SCHEDULED &&
      differenceMs <= twoHoursMs
    ) {
      throw new BadRequestException(
        'SCHEDULED bookings must start more than 2 hours from now',
      );
    }

    return requested;
  }

  private async generateBookingPublicCode() {
    for (
      let attempt = 0;
      attempt < 5;
      attempt++
    ) {
      const suffix =
        randomBytes(3)
          .toString('hex')
          .toUpperCase();

      const code =
        `BK-${suffix}`;

      const exists =
        await this.prisma.booking.findUnique({
          where: {
            publicCode: code,
          },

          select: {
            id: true,
          },
        });

      if (!exists) {
        return code;
      }
    }

    throw new Error(
      'Unable to generate booking public code',
    );
  }
  async cancelBooking(
    userId: string,
    bookingId: string,
    reason: string,
  ) {
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length < 3) {
      throw new BadRequestException({
        code: 'CANCELLATION_REASON_REQUIRED',
        message: 'Please enter a cancellation reason of at least 3 characters.',
      });
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        assignments: {
          where: { status: AssignmentStatus.ACTIVE },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }
    await this.careCircleAuthorization.requireBookingAccess(
      userId,
      bookingId,
    );
    if (booking.status === BookingStatus.CANCELLED) {
      return {
        success: true,
        message: 'This booking has already been cancelled.',
        data: { bookingId, status: BookingStatus.CANCELLED },
      };
    }

    // MVP1 Client cancellation is allowed only before a Caretaker is matched.
    // An ACTIVE assignment is authoritative even if a stale client still shows MATCHING.
    if (
      booking.assignments.length > 0 ||
      [
        BookingStatus.CONFIRMED,
        BookingStatus.IN_PROGRESS,
        BookingStatus.COMPLETED,
      ].some(status => status === booking.status)
    ) {
      throw new BadRequestException({
        code: 'CLIENT_CANCELLATION_LOCKED',
        message: 'This booking can no longer be cancelled because a caretaker has already been matched. Please contact Caretake support if you need help.',
      });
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
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancelledById: userId,
          cancellationReason: cleanReason,
        },
      });
      if (booking.contractSessionId) {
        await tx.contractSession.update({
          where: { id: booking.contractSessionId },
          data: {
            status: ContractSessionStatus.CANCELLED_BY_CLIENT,
            clientCancelledAt: now,
            clientCancellationReason: cleanReason,
            failureReason: ContractFailureReason.CLIENT_CANCELLED,
          },
        });
      }
    });

    // CARE_CIRCLE_EVENT_BOOKING_CANCELLED
    await this.careCircleNotifications.notifyBooking(
      bookingId,
      {
        title: 'Care booking cancelled',
        body: 'A care booking for someone in your Care Circle was cancelled.',
        referenceType: 'Booking',
        referenceId: bookingId,
      },
    );

    return {
      success: true,
      message: 'Your booking has been cancelled.',
      data: { bookingId, status: BookingStatus.CANCELLED },
    };
  }

  async scheduleInstead(
    userId: string,
    bookingId: string,
    dto: ScheduleInsteadDto,
  ) {
    await this.careCircleAuthorization.requireBookingAccess(
      userId,
      bookingId,
    );

    const source = await this.prisma.booking.findFirst({
      where: { id: bookingId },
      include: {
        activities: {
          where: { removedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!source) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }

    if (![BookingStatus.SUBMITTED, BookingStatus.MATCHING, BookingStatus.AWAITING_CLIENT_CONFIRMATION].some(status => status === source.status)) {
      throw new BadRequestException({
        code: 'SCHEDULE_INSTEAD_NOT_AVAILABLE',
        message: 'Schedule Instead is only available before a caretaker is matched.',
      });
    }

    const requestedStartAt = this.resolveRequestedStartTime(
      BookingMode.SCHEDULED,
      dto.requestedStartAt,
    );
    const publicCode = await this.generateBookingPublicCode();
    const now = new Date();
    const hoursUntilStart =
      (requestedStartAt.getTime() - Date.now()) / (60 * 60 * 1000);
    const shouldDefer = hoursUntilStart > 48;

    const replacement = await this.prisma.$transaction(async (tx) => {
      await tx.assignmentAttempt.updateMany({
        where: { bookingId, status: AssignmentAttemptStatus.OFFERED },
        data: { status: AssignmentAttemptStatus.CANCELLED, respondedAt: now },
      });
      await tx.caretakerReservation.updateMany({
        where: { bookingId, status: ReservationStatus.ACTIVE },
        data: { status: ReservationStatus.RELEASED, releasedAt: now },
      });
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancelledById: userId,
          cancellationReason: 'Client chose Schedule Instead',
          quoteExpiresAt: null,
          quoteConfirmedAt: null,
        },
      });

      const created = await tx.booking.create({
        data: {
          publicCode,
          clientId: userId,
          serviceType: source.serviceType,
          bookingMode: BookingMode.SCHEDULED,
          matchingPreference: 'AUTOMATIC' as any,
          transportPreference: 'BEST_AVAILABLE' as any,
          preferredCaretakerId: null,
          careRecipientId: source.careRecipientId,
          requestedStartAt,
          requestedDurationMinutes: source.requestedDurationMinutes,
          serviceLocationId: source.serviceLocationId,
          specialInstructions: source.specialInstructions,
          status: shouldDefer
            ? BookingStatus.SCHEDULED
            : BookingStatus.SUBMITTED,
        },
      });

      if (source.activities.length) {
        await tx.bookingActivity.createMany({
          data: source.activities.map((activity, index) => ({
            bookingId: created.id,
            title: activity.title,
            description: activity.description,
            source: activity.source,
            sortOrder: index,
            createdById: userId,
          })),
        });
      }
      return created;
    });

    const matching = shouldDefer
      ? await this.matchingService.scheduleDeferredMatching(
          replacement.id,
          requestedStartAt,
        )
      : await this.matchingService.startMatching(replacement.id);

    // CARE_CIRCLE_EVENT_BOOKING_RESCHEDULED
    await this.careCircleNotifications.notifyBooking(
      replacement.id,
      {
        title: 'Care booking rescheduled',
        body: 'A Care Circle booking was moved to a new scheduled time.',
        referenceType: 'Booking',
        referenceId: replacement.id,
      },
    );

    return {
      success: true,
      message: shouldDefer
        ? 'Your booking has been scheduled. We will begin finding a caretaker 48 hours before the session.'
        : 'Your booking has been rescheduled and the caretaker search has started.',
      data: {
        previousBookingId: bookingId,
        bookingId: replacement.id,
        matching,
      },
    };
  }

  async updateScheduledBooking(
    userId: string,
    bookingId: string,
    dto: UpdateScheduledBookingDto,
  ) {
    await this.careCircleAuthorization.requireBookingAccess(
      userId,
      bookingId,
    );

    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId },
      select: {
        id: true,
        bookingMode: true,
        status: true,
        matchingCycleStartedAt: true,
        requestedStartAt: true,
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }

    if (
      booking.bookingMode !== BookingMode.SCHEDULED ||
      booking.status !== BookingStatus.SCHEDULED ||
      booking.matchingCycleStartedAt
    ) {
      throw new BadRequestException({
        code: 'SCHEDULE_EDIT_LOCKED',
        message: 'This booking can no longer be edited because caretaker matching has started.',
      });
    }

    const requestedStartAt = this.resolveRequestedStartTime(
      BookingMode.SCHEDULED,
      dto.requestedStartAt,
    );

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        requestedStartAt,
        quoteExpiresAt: null,
        quoteConfirmedAt: null,
      },
    });

    await this.matchingService.scheduleDeferredMatching(
      bookingId,
      requestedStartAt,
    );

    // CARE_CIRCLE_EVENT_SCHEDULE_UPDATED
    await this.careCircleNotifications.notifyBooking(
      bookingId,
      {
        title: 'Care schedule updated',
        body: 'The scheduled time for a Care Circle booking was updated.',
        referenceType: 'Booking',
        referenceId: bookingId,
      },
    );

    return {
      success: true,
      message: 'Your scheduled booking time has been updated.',
      data: { booking: updated },
    };
  }

}
