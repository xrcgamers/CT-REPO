import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AssignmentAttemptStatus,
  AssignmentStatus,
  AssignmentType,
  AvailabilityStatus,
  BookingMode,
  BookingStatus,
  CaretakerStatus,
  MatchingPreference,
  ReservationStatus,
  ServiceType,
  UserStatus,
  SessionActivityStatus,
  SessionStatus,
  TransportMode,
  TransportLegMode,
  TransportPreference,
  TransportJourneyLocationBasis,
  TransportJourneyPurpose,
  TransportJourneyStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { randomBytes } from 'crypto';
import {
  MatchingQueueService,
} from './matching-queue.service';
import { haversineDistanceMeters } from './geo.util';
import { generalizeBookingLocation } from './location-privacy.util';
import { TransportJourneyPlannerService } from '../transport/transport-journey-planner.service';
import { TransportJourneyScoringService } from '../transport/transport-journey-scoring.service';
import { PlannedTransportJourney } from '../transport/transport-journey.types';
import { PricingService } from '../pricing/pricing.service';
import { TransportPricingService } from '../pricing/transport-pricing.service';


@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingQueue: MatchingQueueService,
    private readonly transportJourneyPlanner: TransportJourneyPlannerService,
    private readonly transportJourneyScoring: TransportJourneyScoringService,
    private readonly pricingService: PricingService,
    private readonly transportPricingService: TransportPricingService,
  ) {}


  async retryClientMatching(
    userId: string,
    bookingId: string,
  ) {
    const booking =
      await this.prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          clientId: true,
          status: true,
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    if (booking.clientId !== userId) {
      throw new ForbiddenException(
        'This booking does not belong to you',
      );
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
        data: {
          bookingId: booking.id,
        },
      };
    }

    if (
      booking.status !==
        BookingStatus.MATCHING &&
      booking.status !==
        BookingStatus.SUBMITTED
    ) {
      throw new BadRequestException(
        `Booking cannot retry matching from ${booking.status}`,
      );
    }

    const matching =
      await this.startMatching(
        booking.id,
      );

    const refreshed =
      await this.prisma.booking.findUnique({
        where: {
          id: booking.id,
        },
        include: {
          pricingSnapshot: true,
        },
      });

    return {
      success: true,
      retried: true,
      data: {
        booking: refreshed,
        matching,
      },
    };
  }

  // =========================================================
  // START MATCHING
  // =========================================================

  async startMatching(bookingId: string) {
    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },

        include: {
          preferredCaretaker: true,
          serviceLocation: true,
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    if (
      booking.status !== BookingStatus.SUBMITTED &&
      booking.status !== BookingStatus.MATCHING
    ) {
      throw new BadRequestException(
        `Booking cannot enter matching from ${booking.status}`,
      );
    }

    const scheduledStartAt =
      booking.requestedStartAt;

    const scheduledEndAt =
      this.calculateScheduledEnd(
        scheduledStartAt,
        booking.requestedDurationMinutes,
      );

    /*
     * Specific CT gets the first opportunity, but the preferred CT
     * must pass the same geographic, fresh-location, transport-mode,
     * route viability and pricing checks as automatic matching.
     *
     * Pre-assignment planning always uses the generalized booking
     * point. The exact service location stays private until the CT
     * accepts the assignment.
     */
    if (
      booking.matchingPreference ===
        MatchingPreference.SPECIFIC_CT &&
      booking.preferredCaretakerId &&
      booking.serviceLocation
    ) {
      const generalizedJobLocation =
        generalizeBookingLocation(
          booking.id,
          booking.serviceLocation.latitude,
          booking.serviceLocation.longitude,
        );

      /*
       * Keep parity with the current automatic matcher while matching
       * radii remain configuration work: its widest current round is
       * 50 km. A preferred CT outside that viable range falls back to
       * automatic matching rather than receiving an unpriced offer.
       */
      const preferredCandidates =
        await this.findEligibleCaretakers(
          booking.serviceType,
          scheduledStartAt,
          scheduledEndAt,
          generalizedJobLocation.latitude,
          generalizedJobLocation.longitude,
          50 * 1000,
          booking.transportPreference,
          [],
          booking.preferredCaretakerId,
        );

      const preferredCandidate =
        preferredCandidates.find(
          (candidate) =>
            candidate.id ===
            booking.preferredCaretakerId,
        );

      if (preferredCandidate) {
        return this.prepareBookingQuoteForCaretaker(
          booking.id,
          preferredCandidate.id,
          scheduledStartAt,
          scheduledEndAt,
          1,
          1,
          preferredCandidate.distanceMeters,
          preferredCandidate.matchingScore,
          preferredCandidate.routeDurationSeconds ??
            undefined,
          preferredCandidate.transportMode,
          preferredCandidate.routeProvider,
          booking.transportPreference,
          preferredCandidate.transportAmount,
          preferredCandidate.transportJourneyScore,
          preferredCandidate.transportJourney,
        );
      }
    }

    /*
     * Fall back to automatic matching.
     */
    return this.offerNextCandidate(
      booking.id,
    );
  }

  async listCaretakerAssignments(
  userId: string,
) {
  const caretaker =
    await this.getCaretakerForUser(
      userId,
    );

  const assignments =
    await this.prisma.caretakerAssignment.findMany({
      where: {
        caretakerId:
          caretaker.id,
      },

      include: {
        booking: {
          include: {
            serviceLocation: true,

            /*
             * This endpoint is scoped to the authenticated CT's own
             * active/history assignments, so exact ServiceLocation is
             * allowed here after assignment.
             *
             * Return only this CT's latest selected exact operational
             * journey for the booking.
             */
            transportJourneys: {
              where: {
                caretakerId: caretaker.id,
                purpose:
                  TransportJourneyPurpose.OPERATIONAL_ROUTE,
                status:
                  TransportJourneyStatus.SELECTED,
              },

              orderBy: {
                calculatedAt: 'desc',
              },

              take: 1,

              include: {
                legs: {
                  orderBy: {
                    sequence: 'asc',
                  },
                },
              },
            },

            activities: {
              where: {
                removedAt: null,
              },

              orderBy: {
                sortOrder: 'asc',
              },
            },

            client: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                phone: true,
                profilePhoto: true,
              },
            },

            session: {
              include: {
                activities: {
                  orderBy: {
                    createdAt: 'asc',
                  },
                },
              },
            },
          },
        },
      },

      orderBy: {
        scheduledStartAt: 'asc',
      },
    });

  return {
    success: true,
    data: assignments,
  };
}


  // =========================================================
  // CT OFFERS
  // =========================================================

  async listCaretakerOffers(
    userId: string,
  ) {
    const caretaker =
      await this.getCaretakerForUser(
        userId,
      );

    const now = new Date();

    const offers =
      await this.prisma.assignmentAttempt.findMany({
        where: {
          caretakerId: caretaker.id,

          status:
            AssignmentAttemptStatus.OFFERED,

          expiresAt: {
            gt: now,
          },
        },

        include: {
          booking: {
            include: {
              serviceLocation: true,

              activities: {
                where: {
                  removedAt: null,
                },

                orderBy: {
                  sortOrder: 'asc',
                },
              },
            },
          },

          reservation: true,
        },

        orderBy: {
          offeredAt: 'desc',
        },
      });

    /*
     * IMPORTANT PRIVACY BOUNDARY:
     *
     * The database query may load the exact ServiceLocation because
     * the server needs it for internal work, but an unassigned CT
     * must never receive exact coordinates, addressText, label or
     * providerPlaceId through the offer API.
     */
    const safeOffers = offers.map((offer) => {
      const location =
        offer.booking.serviceLocation;

      if (!location) {
        return offer;
      }

      const generalized =
        generalizeBookingLocation(
          offer.booking.id,
          location.latitude,
          location.longitude,
        );

      const generalizedArea =
        location.district ??
        location.city ??
        location.region ??
        'Approximate service area';

      return {
        ...offer,

        booking: {
          ...offer.booking,

          serviceLocation: {
            id: location.id,
            serviceRegionId:
              location.serviceRegionId,

            /*
             * Preserve the existing field names so the mobile offer
             * screen does not need a special coordinate contract.
             * These are generalized coordinates, not the stored
             * ServiceLocation coordinates.
             */
            latitude:
              generalized.latitude,
            longitude:
              generalized.longitude,

            label:
              generalizedArea,
            addressText:
              generalizedArea,

            city: location.city,
            district: location.district,
            region: location.region,
            country: location.country,

            /*
             * Deliberately omit ownerId and providerPlaceId.
             */
            precision: 'APPROXIMATE',
          },
        },
      };
    });

    return {
      success: true,
      data: safeOffers,
    };
  }

  async handleOfferTimeout(
  attemptId: string,
  bookingId: string,
) {
  const attempt =
    await this.prisma.assignmentAttempt.findUnique({
      where: {
        id: attemptId,
      },

      select: {
        id: true,
        bookingId: true,
        status: true,
        expiresAt: true,
      },
    });

  if (!attempt) {
    return {
      success: true,
      ignored: true,
      reason:
        'ATTEMPT_NOT_FOUND',
    };
  }

  /*
   * The CT may already have accepted or
   * declined before the delayed job fired.
   */
  if (
    attempt.status !==
    AssignmentAttemptStatus.OFFERED
  ) {
    return {
      success: true,
      ignored: true,
      reason:
        'ATTEMPT_ALREADY_RESOLVED',
    };
  }

  /*
   * Defensive check in case Redis delivers
   * slightly earlier than intended.
   */
  if (
    attempt.expiresAt.getTime() >
    Date.now()
  ) {
    await this.matchingQueue
      .scheduleOfferTimeout(
        attempt.id,
        bookingId,
        attempt.expiresAt,
      );

    return {
      success: true,
      rescheduled: true,
    };
  }

  await this.expireAttempt(
    attempt.id,
  );

  const booking =
    await this.prisma.booking.findUnique({
      where: {
        id: bookingId,
      },

      select: {
        status: true,
      },
    });

  if (
    booking?.status !==
    BookingStatus.MATCHING
  ) {
    return {
      success: true,
      expired: true,
      cascaded: false,
    };
  }

  const next =
    await this.offerNextCandidate(
      bookingId,
    );

  return {
    success: true,
    expired: true,
    cascaded: true,
    next,
  };
}


  // =========================================================
  // ACCEPT OFFER
  // =========================================================

  async acceptOffer(
    userId: string,
    attemptId: string,
  ) {
    const caretaker =
      await this.getCaretakerForUser(
        userId,
      );

    /*
     * Check expiry OUTSIDE the transaction.
     * If expired, persist the timeout first,
     * cascade matching, then reject acceptance.
     */
    const precheck =
      await this.prisma.assignmentAttempt.findUnique({
        where: {
          id: attemptId,
        },

        include: {
          reservation: true,
        },
      });

    if (!precheck) {
      throw new NotFoundException(
        'Assignment offer not found',
      );
    }

    if (
      precheck.caretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException(
        'This assignment offer does not belong to you',
      );
    }

    if (
      precheck.status !==
      AssignmentAttemptStatus.OFFERED
    ) {
      throw new BadRequestException(
        'Assignment offer is no longer active',
      );
    }

    if (
      precheck.expiresAt.getTime() <=
      Date.now()
    ) {
      await this.expireAttempt(
        precheck.id,
      );

      await this.offerNextCandidate(
        precheck.bookingId,
      );

      throw new BadRequestException(
        'Assignment offer has expired',
      );
    }

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const attempt =
            await tx.assignmentAttempt.findUnique({
              where: {
                id: attemptId,
              },

              include: {
                reservation: true,

                booking: {
                  include: {
                    serviceLocation: true,

                    activities: {
                      where: {
                        removedAt: null,
                      },

                      orderBy: {
                        sortOrder: 'asc',
                      },
                    },

                    session: {
                      include: {
                        activities: true,
                      },
                    },
                  },
                },
              },
            });

          if (!attempt) {
            throw new NotFoundException(
              'Assignment offer not found',
            );
          }

          if (
            attempt.caretakerId !==
            caretaker.id
          ) {
            throw new ForbiddenException(
              'This assignment offer does not belong to you',
            );
          }

          if (
            attempt.status !==
            AssignmentAttemptStatus.OFFERED
          ) {
            throw new BadRequestException(
              'Assignment offer is no longer active',
            );
          }

          if (
            attempt.expiresAt.getTime() <=
            Date.now()
          ) {
            throw new BadRequestException(
              'Assignment offer has expired',
            );
          }

          if (
            attempt.booking.status !==
            BookingStatus.MATCHING
          ) {
            throw new BadRequestException(
              'Booking is no longer being matched',
            );
          }

          if (
            !attempt.reservation ||
            attempt.reservation.status !==
              ReservationStatus.ACTIVE
          ) {
            throw new BadRequestException(
              'Caretaker reservation is no longer active',
            );
          }

          const existingBookingAssignment =
            await tx.caretakerAssignment.findFirst({
              where: {
                bookingId:
                  attempt.bookingId,

                status:
                  AssignmentStatus.ACTIVE,
              },

              select: {
                id: true,
              },
            });

          if (existingBookingAssignment) {
            throw new BadRequestException(
              'Booking already has an active caretaker assignment',
            );
          }

          const overlappingAssignment =
            await tx.caretakerAssignment.findFirst({
              where: {
                caretakerId:
                  caretaker.id,

                status:
                  AssignmentStatus.ACTIVE,

                scheduledStartAt: {
                  lt:
                    attempt.reservation
                      .scheduledEndAt,
                },

                scheduledEndAt: {
                  gt:
                    attempt.reservation
                      .scheduledStartAt,
                },
              },

              select: {
                id: true,
              },
            });

          if (overlappingAssignment) {
            throw new BadRequestException(
              'You already have another assignment during this time',
            );
          }

          const assignmentType =
            attempt.booking
              .matchingPreference ===
              MatchingPreference.SPECIFIC_CT &&
            attempt.booking
              .preferredCaretakerId ===
              caretaker.id
              ? AssignmentType.SPECIFIC
              : AssignmentType.AUTOMATIC;

          const assignment =
            await tx.caretakerAssignment.create({
              data: {
                bookingId:
                  attempt.bookingId,

                caretakerId:
                  caretaker.id,

                type:
                  assignmentType,

                status:
                  AssignmentStatus.ACTIVE,

                scheduledStartAt:
                  attempt.reservation
                    .scheduledStartAt,

                scheduledEndAt:
                  attempt.reservation
                    .scheduledEndAt,
              },
            });

          let session =
            attempt.booking.session;

          if (!session) {
            session =
              await tx.session.create({
                data: {
                  publicCode:
                    this.generateSessionPublicCode(),

                  bookingId:
                    attempt.booking.id,

                  clientId:
                    attempt.booking.clientId,

                  caretakerId:
                    caretaker.id,

                  status:
                    SessionStatus.UPCOMING,

                  scheduledStartAt:
                    attempt.reservation
                      .scheduledStartAt,

                  scheduledEndAt:
                    attempt.reservation
                      .scheduledEndAt,

                  activities: {
                    create:
                      attempt.booking.activities.map(
                        (activity) => ({
                          sourceBookingActivityId:
                            activity.id,

                          title:
                            activity.title,

                          description:
                            activity.description,

                          createdById:
                            activity.createdById,

                          status:
                            SessionActivityStatus.PENDING,
                        }),
                      ),
                  },
                },

                include: {
                  activities: true,
                },
              });
          }

          const now =
            new Date();

          /*
           * Re-plan against the exact service location only after the
           * CT has accepted. Failure to create an operational route
           * must not invalidate an otherwise valid assignment.
           */
          let exactOperationalJourney:
            PlannedTransportJourney | null = null;

          if (attempt.booking.serviceLocation) {
            const caretakerTransport =
              await tx.caretakerProfile.findUnique({
                where: {
                  id: caretaker.id,
                },

                select: {
                  currentLatitude: true,
                  currentLongitude: true,

                  transportModes: {
                    where: {
                      active: true,
                    },

                    select: {
                      mode: true,
                    },
                  },
                },
              });

            if (
              caretakerTransport?.currentLatitude !== null &&
              caretakerTransport?.currentLatitude !== undefined &&
              caretakerTransport.currentLongitude !== null &&
              caretakerTransport.currentLongitude !== undefined
            ) {
              try {
                const viableJourneys =
                  await this.transportJourneyPlanner.findViableJourneys({
                    caretakerLocation: {
                      latitude:
                        caretakerTransport.currentLatitude,
                      longitude:
                        caretakerTransport.currentLongitude,
                    },

                    clientLocation: {
                      latitude:
                        attempt.booking.serviceLocation.latitude,
                      longitude:
                        attempt.booking.serviceLocation.longitude,
                    },

                    availableModes:
                      caretakerTransport.transportModes.map(
                        (item) => item.mode,
                      ),
                  });

                /*
                 * Operational navigation is not a new financial quote.
                 * BEST_AVAILABLE is used to recommend a practical
                 * exact-location route. The matching quote remains the
                 * source of the client transport charge.
                 */
                exactOperationalJourney =
                  this.transportJourneyScoring.selectBestJourney(
                    viableJourneys,
                    TransportPreference.BEST_AVAILABLE,
                  )?.journey ?? null;
              } catch {
                exactOperationalJourney = null;
              }
            }
          }

          if (attempt.transportJourneyId) {
            await tx.transportJourney.updateMany({
              where: {
                id: attempt.transportJourneyId,
                status: TransportJourneyStatus.ESTIMATED,
              },

              data: {
                status: TransportJourneyStatus.SELECTED,
                selectedAt: now,
                replacedAt: null,
                billable: true,
              },
            });
          }

          if (exactOperationalJourney) {
            const operationalPricing =
              this.extractJourneyPricingSnapshot(
                exactOperationalJourney,
              );

            await tx.transportJourney.create({
              data: {
                bookingId:
                  attempt.booking.id,

                caretakerId:
                  caretaker.id,

                status:
                  TransportJourneyStatus.SELECTED,

                purpose:
                  TransportJourneyPurpose.OPERATIONAL_ROUTE,

                billable: false,

                locationBasis:
                  TransportJourneyLocationBasis.EXACT_CLIENT_LOCATION,

                selectedAt: now,

                totalDistanceMeters:
                  exactOperationalJourney.totalDistanceMeters,

                totalDurationSeconds:
                  exactOperationalJourney.totalDurationSeconds,

                /*
                 * Retained for route explanation only.
                 * billable=false guarantees this amount is not used
                 * as the client's accepted transport charge.
                 */
                totalTransportAmount:
                  exactOperationalJourney.totalTransportAmount,

                finalLegDistanceMeters:
                  exactOperationalJourney.finalLegDistanceMeters,

                transferCount:
                  exactOperationalJourney.transferCount,

                routeProvider:
                  this.getJourneyRouteProvider(
                    exactOperationalJourney,
                  ),

                pricingPolicyId:
                  operationalPricing.pricingPolicyId,

                pricingPolicyVersion:
                  operationalPricing.pricingPolicyVersion,

                legs: {
                  create:
                    exactOperationalJourney.legs.map(
                      (leg) => ({
                        sequence: leg.sequence,
                        mode: leg.mode,

                        originLatitude:
                          leg.origin.latitude,
                        originLongitude:
                          leg.origin.longitude,

                        destinationLatitude:
                          leg.destination.latitude,
                        destinationLongitude:
                          leg.destination.longitude,

                        originTaxiNodeId:
                          leg.originTaxiNodeId ?? null,

                        destinationTaxiNodeId:
                          leg.destinationTaxiNodeId ?? null,

                        distanceMeters:
                          leg.distanceMeters,

                        durationSeconds:
                          leg.durationSeconds,

                        amount: leg.amount,

                        routeProvider:
                          leg.routeProvider ?? null,

                        calculationDetails:
                          leg.calculationDetails
                            ? (leg.calculationDetails as Prisma.InputJsonValue)
                            : undefined,
                      }),
                    ),
                },
              },
            });
          }

          /*
           * Capture other active offers before cancelling them so
           * their transport estimates can be retired as well.
           */
          const otherOfferedAttempts =
            await tx.assignmentAttempt.findMany({
              where: {
                bookingId: attempt.booking.id,

                id: {
                  not: attempt.id,
                },

                status:
                  AssignmentAttemptStatus.OFFERED,
              },

              select: {
                transportJourneyId: true,
              },
            });

          const otherJourneyIds =
            otherOfferedAttempts
              .map((item) => item.transportJourneyId)
              .filter(
                (id): id is string => Boolean(id),
              );

          await tx.assignmentAttempt.update({
            where: {
              id:
                attempt.id,
            },

            data: {
              status:
                AssignmentAttemptStatus.ACCEPTED,

              respondedAt:
                now,
            },
          });

          await tx.caretakerReservation.update({
            where: {
              id:
                attempt.reservation.id,
            },

            data: {
              status:
                ReservationStatus.CONVERTED,

              convertedAt:
                now,
            },
          });

          await tx.booking.update({
            where: {
              id:
                attempt.booking.id,
            },

            data: {
              status:
                BookingStatus.CONFIRMED,

              confirmedAt:
                now,
            },
          });

          await tx.assignmentAttempt.updateMany({
            where: {
              bookingId:
                attempt.booking.id,

              id: {
                not:
                  attempt.id,
              },

              status:
                AssignmentAttemptStatus.OFFERED,
            },

            data: {
              status:
                AssignmentAttemptStatus.CANCELLED,

              respondedAt:
                now,
            },
          });

          if (otherJourneyIds.length > 0) {
            await tx.transportJourney.updateMany({
              where: {
                id: {
                  in: otherJourneyIds,
                },

                status:
                  TransportJourneyStatus.ESTIMATED,
              },

              data: {
                status:
                  TransportJourneyStatus.REPLACED,
                replacedAt: now,
              },
            });
          }

          await tx.caretakerReservation.updateMany({
            where: {
              bookingId:
                attempt.booking.id,

              id: {
                not:
                  attempt.reservation.id,
              },

              status:
                ReservationStatus.ACTIVE,
            },

            data: {
              status:
                ReservationStatus.RELEASED,

              releasedAt:
                now,
            },
          });

          return {
            assignment,
            session,
          };
        },
      );

    return {
      success: true,

      message:
        'Assignment accepted',

      data: {
        bookingId:
          precheck.bookingId,

        assignment:
          result.assignment,

        session:
          result.session,
      },
    };
  }

  // =========================================================
  // DECLINE OFFER
  // =========================================================

  async declineOffer(
    userId: string,
    attemptId: string,
  ) {
    const caretaker =
      await this.getCaretakerForUser(
        userId,
      );

    const attempt =
      await this.prisma.assignmentAttempt.findUnique({
        where: {
          id: attemptId,
        },

        include: {
          reservation: true,
        },
      });

    if (!attempt) {
      throw new NotFoundException(
        'Assignment offer not found',
      );
    }

    if (
      attempt.caretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException(
        'This assignment offer does not belong to you',
      );
    }

    if (
      attempt.status !==
      AssignmentAttemptStatus.OFFERED
    ) {
      throw new BadRequestException(
        'This assignment offer is no longer available',
      );
    }

    const now = new Date();

    await this.prisma.$transaction(
      async (tx) => {
        await tx.assignmentAttempt.update({
          where: {
            id: attempt.id,
          },

          data: {
            status:
              AssignmentAttemptStatus.DECLINED,

            respondedAt: now,
          },
        });

        if (attempt.transportJourneyId) {
          await tx.transportJourney.updateMany({
            where: {
              id: attempt.transportJourneyId,
              status:
                TransportJourneyStatus.ESTIMATED,
            },

            data: {
              status:
                TransportJourneyStatus.REPLACED,
              replacedAt: now,
            },
          });
        }

        if (
          attempt.reservation &&
          attempt.reservation.status ===
            ReservationStatus.ACTIVE
        ) {
          await tx.caretakerReservation.update({
            where: {
              id:
                attempt.reservation.id,
            },

            data: {
              status:
                ReservationStatus.RELEASED,

              releasedAt: now,
            },
          });
        }
      },
    );

    /*
     * Immediately cascade to the next CT.
     */
    const nextOffer =
      await this.offerNextCandidate(
        attempt.bookingId,
      );

    return {
      success: true,

      message:
        'Assignment declined successfully',

      data: {
        bookingId:
          attempt.bookingId,

        attemptId:
          attempt.id,

        nextMatchingStep:
          nextOffer,
      },
    };
  }

  // =========================================================
  // EXPIRED OFFER PROCESSING
  // Called later by our background worker.
  // =========================================================

  async processExpiredOffers() {
    const now = new Date();

    const expiredAttempts =
      await this.prisma.assignmentAttempt.findMany({
        where: {
          status:
            AssignmentAttemptStatus.OFFERED,

          expiresAt: {
            lte: now,
          },
        },

        select: {
          id: true,
          bookingId: true,
        },

        orderBy: {
          expiresAt: 'asc',
        },

        take: 100,
      });

    const bookingIds =
      new Set<string>();

    for (
      const attempt of expiredAttempts
    ) {
      await this.expireAttempt(
        attempt.id,
      );

      bookingIds.add(
        attempt.bookingId,
      );
    }

    const cascades = [];

    for (
      const bookingId of bookingIds
    ) {
      const booking =
        await this.prisma.booking.findUnique({
          where: {
            id: bookingId,
          },

          select: {
            status: true,
          },
        });

      if (
        booking?.status ===
        BookingStatus.MATCHING
      ) {
        const result =
          await this.offerNextCandidate(
            bookingId,
          );

        cascades.push(result);
      }
    }

    return {
      success: true,

      data: {
        expiredCount:
          expiredAttempts.length,

        affectedBookings:
          bookingIds.size,

        cascades,
      },
    };
  }

  // =========================================================
  // CASCADE TO NEXT CT
  // =========================================================

 private async offerNextCandidate(
  bookingId: string,
) {
  const booking =
    await this.prisma.booking.findUnique({
      where: {
        id: bookingId,
      },

      include: {
        serviceLocation: true,
      },
    });

  if (!booking) {
    throw new NotFoundException(
      'Booking not found',
    );
  }

  if (
    booking.status ===
      BookingStatus.CONFIRMED ||
    booking.status ===
      BookingStatus.CANCELLED ||
    booking.status ===
      BookingStatus.COMPLETED ||
    booking.status ===
      BookingStatus.EXPIRED
  ) {
    return {
      offered: false,
      reason:
        'BOOKING_NO_LONGER_MATCHABLE',
    };
  }

  if (
    booking.status ===
    BookingStatus.AWAITING_CLIENT_CONFIRMATION
  ) {
    return {
      quoted: false,
      reason:
        'CLIENT_QUOTE_ALREADY_PENDING',
    };
  }

  if (!booking.serviceLocation) {
    throw new BadRequestException(
      'Booking does not have a service location',
    );
  }

  /*
   * Pre-assignment matching operates against a stable generalized
   * service-area point. The exact ServiceLocation remains private
   * until a CT has accepted the assignment.
   */
  const generalizedJobLocation =
    generalizeBookingLocation(
      booking.id,
      booking.serviceLocation.latitude,
      booking.serviceLocation.longitude,
    );

  const scheduledStartAt =
    booking.requestedStartAt;

  const scheduledEndAt =
    this.calculateScheduledEnd(
      scheduledStartAt,
      booking.requestedDurationMinutes,
    );

  const previousAttempts =
    await this.prisma.assignmentAttempt.findMany({
      where: {
        bookingId,
      },

      select: {
        caretakerId: true,
        sequenceNumber: true,
        matchingRound: true,
        status: true,
      },

      orderBy: {
        sequenceNumber: 'asc',
      },
    });

  const hasActiveOffer =
    previousAttempts.some(
      (attempt) =>
        attempt.status ===
        AssignmentAttemptStatus.OFFERED,
    );

  if (hasActiveOffer) {
    return {
      offered: false,
      reason:
        'ACTIVE_OFFER_ALREADY_EXISTS',
    };
  }

  const attemptedCaretakerIds =
    previousAttempts.map(
      (attempt) =>
        attempt.caretakerId,
    );

  /*
   * Radius expansion strategy:
   *
   * Round 1: 10 km
   * Round 2: 25 km
   * Round 3: 50 km
   *
   * We will move these values into
   * SystemConfig after this path is tested.
   */
  const radiusStepsKm = [
    10,
    25,
    50,
  ];

  let candidates:
    Awaited<
      ReturnType<
        typeof this.findEligibleCaretakers
      >
    > = [];

  let selectedRound = 1;

  for (
    let index = 0;
    index < radiusStepsKm.length;
    index++
  ) {
    const radiusKm =
      radiusStepsKm[index];

    candidates =
      await this.findEligibleCaretakers(
        booking.serviceType,
        scheduledStartAt,
        scheduledEndAt,
        generalizedJobLocation.latitude,
        generalizedJobLocation.longitude,
        radiusKm * 1000,
        booking.transportPreference,
        attemptedCaretakerIds,
      );

    if (candidates.length > 0) {
      selectedRound =
        index + 1;

      break;
    }
  }

  if (candidates.length === 0) {
    await this.prisma.booking.update({
      where: {
        id: booking.id,
      },

      data: {
        status:
          BookingStatus.MATCHING,
      },
    });

    return {
      offered: false,

      reason:
        'NO_ELIGIBLE_CANDIDATES',

      bookingId:
        booking.id,

      publicCode:
        booking.publicCode,

      message:
        'No eligible caretaker was found within the current matching radius. Manager escalation is required.',
    };
  }

  const previousMaxSequence =
    previousAttempts.reduce(
      (max, attempt) =>
        Math.max(
          max,
          attempt.sequenceNumber,
        ),
      0,
    );

  const candidate =
    candidates[0];

  return this.prepareBookingQuoteForCaretaker(
    booking.id,
    candidate.id,
    scheduledStartAt,
    scheduledEndAt,
    previousMaxSequence + 1,
    selectedRound,
    candidate.distanceMeters,
    candidate.matchingScore,
    candidate.routeDurationSeconds ?? undefined,
    candidate.transportMode,
    candidate.routeProvider,
    booking.transportPreference,
    candidate.transportAmount,
    candidate.transportJourneyScore,
    candidate.transportJourney,
  );
}

  // =========================================================
  // FIND ELIGIBLE CTS
  // =========================================================

  private async findEligibleCaretakers(
    serviceType: ServiceType,
    scheduledStartAt: Date,
    scheduledEndAt: Date,
    jobLatitude: number,
    jobLongitude: number,
    maximumDistanceMeters: number,
    transportPreference: TransportPreference,
    excludeCaretakerIds: string[] = [],
    onlyCaretakerId?: string,
  ) {
    const locationCutoff = new Date(
      Date.now() - 30 * 60 * 1000,
    );

    const caretakers =
      await this.prisma.caretakerProfile.findMany({
        where: {
          ...(onlyCaretakerId
            ? {
                id: onlyCaretakerId,
              }
            : {}),

          operationalStatus: CaretakerStatus.ACTIVE,
          availabilityStatus: AvailabilityStatus.AVAILABLE,

          currentLatitude: {
            not: null,
          },

          currentLongitude: {
            not: null,
          },

          currentLocationAt: {
            gte: locationCutoff,
          },

          ...(excludeCaretakerIds.length > 0
            ? {
                id: {
                  notIn: excludeCaretakerIds,
                },
              }
            : {}),

          user: {
            status: UserStatus.ACTIVE,
            deletedAt: null,
          },

          services: {
            some: {
              serviceType,
              active: true,
            },
          },

          transportModes: {
            some: {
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
          currentLocationAt: true,

          transportModes: {
            where: {
              active: true,
            },

            select: {
              mode: true,
            },
          },
        },

        take: 100,
      });

    const shortlist: Array<{
      caretaker: (typeof caretakers)[number];
      haversineDistanceMeters: number;
    }> = [];

    for (const caretaker of caretakers) {
      if (
        caretaker.currentLatitude === null ||
        caretaker.currentLongitude === null
      ) {
        continue;
      }

      if (
        caretaker.currentLocationAccuracy !== null &&
        caretaker.currentLocationAccuracy > 1000
      ) {
        continue;
      }

      const straightLineDistanceMeters =
        haversineDistanceMeters(
          jobLatitude,
          jobLongitude,
          caretaker.currentLatitude,
          caretaker.currentLongitude,
        );

      /*
       * Cheap first-stage geographic filter.
       * The multimodal planner is only invoked for
       * nearby finalists so external routing calls
       * remain bounded.
       */
      if (
        straightLineDistanceMeters >
        maximumDistanceMeters
      ) {
        continue;
      }

      const available =
        await this.hasNoBookingConflict(
          caretaker.id,
          scheduledStartAt,
          scheduledEndAt,
        );

      if (!available) {
        continue;
      }

      shortlist.push({
        caretaker,
        haversineDistanceMeters:
          straightLineDistanceMeters,
      });
    }

    shortlist.sort(
      (a, b) =>
        a.haversineDistanceMeters -
        b.haversineDistanceMeters,
    );

    const finalists = shortlist.slice(0, 10);

    const planned = await Promise.all(
      finalists.map(async (entry) => {
        const { caretaker } = entry;

        const availableModes =
          caretaker.transportModes.map(
            (item) => item.mode,
          );

        /*
         * MVP nearby rule:
         * a qualified/available/conflict-free CT within 3 km
         * cannot be removed from matching because external
         * routing or the taxi network failed.
         */
        if (
          entry.haversineDistanceMeters <=
          3000
        ) {
          const nearbyJourney =
            await this.buildNearbyDirectJourney(
              caretaker.currentLatitude!,
              caretaker.currentLongitude!,
              jobLatitude,
              jobLongitude,
              entry.haversineDistanceMeters,
              availableModes,
            );

          if (nearbyJourney) {
            const proximityRatio =
              Math.min(
                entry.haversineDistanceMeters /
                  3000,
                1,
              );

            return {
              caretaker,
              journey: nearbyJourney,
              journeyScore:
                1 -
                proximityRatio * 0.25,
            };
          }
        }

        try {
          const journeys =
            await this.transportJourneyPlanner.findViableJourneys(
              {
                caretakerLocation: {
                  latitude:
                    caretaker.currentLatitude!,
                  longitude:
                    caretaker.currentLongitude!,
                },

                clientLocation: {
                  latitude: jobLatitude,
                  longitude: jobLongitude,
                },

                availableModes,
              },
            );

          if (journeys.length === 0) {
            return null;
          }

          const withinRadius = journeys.filter(
            (journey) =>
              journey.totalDistanceMeters <=
              maximumDistanceMeters,
          );

          if (withinRadius.length === 0) {
            return null;
          }

          const selected =
            this.transportJourneyScoring.selectBestJourney(
              withinRadius,
              transportPreference,
            );

          if (!selected) {
            return null;
          }

          return {
            caretaker,
            journey: selected.journey,
            journeyScore: selected.score,
          };
        } catch {
          return null;
        }
      }),
    );

    const usable = planned.filter(
      (
        candidate,
      ): candidate is NonNullable<
        typeof candidate
      > => candidate !== null,
    );

    const eligible: Array<{
      id: string;
      publicCode: string;
      distanceMeters: number;
      routeDurationSeconds: number | null;
      routeProvider: string;
      transportMode: TransportMode;
      matchingScore: number;
      transportAmount: number;
      transportJourneyScore: number;
      transportJourney: PlannedTransportJourney;
      rating: number;
      completionRate: number;
      totalJobs: number;
    }> = [];

    for (const candidate of usable) {
      const { caretaker, journey } = candidate;

      const completionScore = Math.max(
        0,
        Math.min(
          caretaker.completionRate,
          100,
        ),
      );

      const ratingScore =
        caretaker.totalRatings > 0
          ? Math.max(
              0,
              Math.min(
                (caretaker.rating / 5) * 100,
                100,
              ),
            )
          : 70;

      const workloadScore =
        caretaker.totalJobs < 10
          ? 100
          : caretaker.totalJobs < 50
            ? 80
            : 60;

      /*
       * Journey scoring owns transport preference:
       * proximity, ETA, fare and transfers.
       *
       * CT reliability remains a separate matching concern.
       * This prevents rating from dominating transport fitness.
       */
      const journeyScore100 =
        candidate.journeyScore * 100;

      const matchingScore =
        journeyScore100 * 0.7 +
        completionScore * 0.15 +
        ratingScore * 0.1 +
        workloadScore * 0.05;

      const paidLeg =
        journey.legs.find(
          (leg) =>
            leg.mode !== 'WALK',
        );

      const primaryTransportMode =
        paidLeg?.mode === 'BODA'
          ? TransportMode.BODA
          : paidLeg?.mode === 'PUBLIC_TAXI'
            ? TransportMode.PUBLIC_TAXI
            : TransportMode.OWN_TRANSPORT;

      const routeProvider =
        journey.legs
          .map((leg) => leg.routeProvider)
          .filter(
            (provider): provider is string =>
              Boolean(provider),
          )
          .join('+') || 'MULTIMODAL_ESTIMATE';

      eligible.push({
        id: caretaker.id,
        publicCode: caretaker.publicCode,

        distanceMeters:
          journey.totalDistanceMeters,

        routeDurationSeconds:
          journey.totalDurationSeconds,

        routeProvider,

        transportMode:
          primaryTransportMode,

        matchingScore: Number(
          matchingScore.toFixed(2),
        ),

        transportAmount:
          journey.totalTransportAmount,

        transportJourneyScore: Number(
          candidate.journeyScore.toFixed(6),
        ),

        transportJourney: journey,

        rating: caretaker.rating,
        completionRate:
          caretaker.completionRate,
        totalJobs: caretaker.totalJobs,
      });
    }

    eligible.sort(
      (a, b) =>
        b.matchingScore -
          a.matchingScore ||
        a.routeDurationSeconds! -
          b.routeDurationSeconds! ||
        a.transportAmount -
          b.transportAmount ||
        a.distanceMeters -
          b.distanceMeters,
    );

    return eligible;
  }

  /**
   * Coordinate-only direct journey for nearby CTs.
   * Fare still comes from the active Caretake pricing policy.
   */
  private async buildNearbyDirectJourney(
    caretakerLatitude: number,
    caretakerLongitude: number,
    clientLatitude: number,
    clientLongitude: number,
    straightLineDistanceMeters: number,
    availableModes: TransportMode[],
  ): Promise<PlannedTransportJourney | null> {
    const directMode =
      availableModes.includes(
        TransportMode.BODA,
      )
        ? TransportMode.BODA
        : availableModes.includes(
              TransportMode.OWN_TRANSPORT,
            )
          ? TransportMode.OWN_TRANSPORT
          : null;

    if (!directMode) {
      return null;
    }

    const sameLocationThresholdMeters =
      30;

    const roadFactor =
      directMode === TransportMode.BODA
        ? 1.2
        : 1.25;

    const estimatedDistanceMeters =
      straightLineDistanceMeters <=
      sameLocationThresholdMeters
        ? 0
        : Math.round(
            straightLineDistanceMeters *
              roadFactor,
          );

    const averageSpeedKph = 25;

    const estimatedTravelSeconds =
      estimatedDistanceMeters === 0
        ? 0
        : Math.max(
            1,
            Math.ceil(
              estimatedDistanceMeters /
                ((averageSpeedKph * 1000) /
                  3600),
            ),
          );

    let transportAmount = 0;
    let pricingPolicyId:
      string | null = null;
    let pricingPolicyVersion:
      number | null = null;

    if (estimatedDistanceMeters === 0) {
      const activePolicy =
        await this.pricingService.getActivePolicy();

      pricingPolicyId =
        activePolicy.id;

      pricingPolicyVersion =
        activePolicy.version;
    } else {
      try {
        const quote =
          await this.transportPricingService.calculate({
            transportMode:
              directMode,
            routeDistanceMeters:
              estimatedDistanceMeters,
            estimatedTravelSeconds,
          });

        transportAmount =
          quote.transportAmount;

        pricingPolicyId =
          quote.pricingPolicyId;

        pricingPolicyVersion =
          quote.policyVersion;
      } catch {
        return null;
      }
    }

    const legMode =
      directMode === TransportMode.BODA
        ? TransportLegMode.BODA
        : TransportLegMode.OWN_TRANSPORT;

    return {
      availableModes,

      legs: [
        {
          sequence: 1,
          mode: legMode,

          origin: {
            latitude:
              caretakerLatitude,
            longitude:
              caretakerLongitude,
          },

          destination: {
            latitude:
              clientLatitude,
            longitude:
              clientLongitude,
          },

          distanceMeters:
            estimatedDistanceMeters,

          durationSeconds:
            estimatedTravelSeconds,

          amount:
            transportAmount,

          routeProvider:
            'CARETAKE_COORDINATE_ESTIMATE',

          calculationDetails: {
            calculation:
              'NEARBY_DIRECT_COORDINATE_ESTIMATE',

            pricingPolicyId,
            pricingPolicyVersion,

            straightLineDistanceMeters:
              Math.round(
                straightLineDistanceMeters,
              ),

            roadFactor,
            averageSpeedKph,
            sameLocationThresholdMeters,
          },
        },
      ],

      totalDistanceMeters:
        estimatedDistanceMeters,

      totalDurationSeconds:
        estimatedTravelSeconds,

      totalTransportAmount:
        transportAmount,

      finalLegDistanceMeters:
        estimatedDistanceMeters,

      transferCount: 0,
    };
  }

  // =========================================================
  // SINGLE CT ELIGIBILITY
  // =========================================================

  private async isCaretakerEligible(
    caretakerId: string,
    serviceType: ServiceType,
    scheduledStartAt: Date,
    scheduledEndAt: Date,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findFirst({
        where: {
          id: caretakerId,

          operationalStatus:
            CaretakerStatus.ACTIVE,

          availabilityStatus:
            AvailabilityStatus.AVAILABLE,

          user: {
            status:
              UserStatus.ACTIVE,

            deletedAt: null,
          },

          services: {
            some: {
              serviceType,
              active: true,
            },
          },

          transportModes: {
            some: {
              active: true,
            },
          },
        },

        select: {
          id: true,
        },
      });

    if (!caretaker) {
      return false;
    }

    return this.hasNoBookingConflict(
      caretaker.id,
      scheduledStartAt,
      scheduledEndAt,
    );
  }

  // =========================================================
  // SCHEDULE CONFLICT CHECK
  // =========================================================

  private async hasNoBookingConflict(
    caretakerId: string,
    scheduledStartAt: Date,
    scheduledEndAt: Date,
  ) {
    const assignmentConflict =
      await this.prisma.caretakerAssignment.findFirst({
        where: {
          caretakerId,

          status:
            AssignmentStatus.ACTIVE,

          scheduledStartAt: {
            lt:
              scheduledEndAt,
          },

          scheduledEndAt: {
            gt:
              scheduledStartAt,
          },
        },

        select: {
          id: true,
        },
      });

    if (assignmentConflict) {
      return false;
    }

    const reservationConflict =
      await this.prisma.caretakerReservation.findFirst({
        where: {
          caretakerId,

          status:
            ReservationStatus.ACTIVE,

          expiresAt: {
            gt:
              new Date(),
          },

          scheduledStartAt: {
            lt:
              scheduledEndAt,
          },

          scheduledEndAt: {
            gt:
              scheduledStartAt,
          },
        },

        select: {
          id: true,
        },
      });

    return !reservationConflict;
  }

  // =========================================================
  // PREPARE CLIENT PRICE QUOTE
  // No CT offer is created at this stage.
  // =========================================================

  private async prepareBookingQuoteForCaretaker(
    bookingId: string,
    caretakerId: string,
    scheduledStartAt: Date,
    scheduledEndAt: Date,
    sequenceNumber: number,
    matchingRound: number,
    distanceMeters?: number,
    matchingScore?: number,
    routeDurationSeconds?: number,
    transportMode?: TransportMode,
    routeProvider?: string,
    transportPreference?: TransportPreference,
    transportAmount?: number,
    transportJourneyScore?: number,
    transportJourney?: PlannedTransportJourney,
  ) {
    const now = new Date();

    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },

        select: {
          id: true,
          publicCode: true,
          bookingMode: true,
          status: true,
          requestedDurationMinutes: true,
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    if (
      booking.status !==
        BookingStatus.SUBMITTED &&
      booking.status !==
        BookingStatus.MATCHING
    ) {
      throw new BadRequestException(
        'Booking is no longer available for matching',
      );
    }

    if (!transportJourney) {
      throw new BadRequestException(
        'A viable transport journey is required before the client quote can be created',
      );
    }

    const selectedTransportAmount =
      transportAmount ??
      transportJourney.totalTransportAmount;

    if (
      !Number.isInteger(
        selectedTransportAmount,
      ) ||
      selectedTransportAmount < 0
    ) {
      throw new BadRequestException(
        'Transport quote is invalid',
      );
    }

    /*
     * Client quote validity:
     * NOW / SOON = 2 minutes.
     * SCHEDULED = 10 minutes.
     *
     * The CT is reserved silently for this period.
     * No AssignmentAttempt exists yet and the CT is not alerted.
     */
    const quoteSeconds =
      booking.bookingMode ===
      BookingMode.SCHEDULED
        ? 10 * 60
        : 2 * 60;

    const quoteExpiresAt =
      new Date(
        now.getTime() +
          quoteSeconds * 1000,
      );

    /*
     * Care pricing remains independent of matching.
     * Transport is added only after a viable CT journey exists.
     */
    const careQuote =
      await this.pricingService.getHourlyBookingQuote(
        booking.requestedDurationMinutes,
      );

    const transportPricing =
      this.extractJourneyPricingSnapshot(
        transportJourney,
      );

    /*
     * A pricing-policy activation racing with matching must not
     * produce a mixed-policy client quote.
     */
    if (
      transportPricing.pricingPolicyId &&
      transportPricing.pricingPolicyId !==
        careQuote.pricingPolicyId
    ) {
      throw new BadRequestException(
        'Pricing changed while the booking was being matched. Please retry matching.',
      );
    }

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const freshBooking =
            await tx.booking.findUnique({
              where: {
                id: bookingId,
              },

              select: {
                id: true,
                status: true,
                pricingSnapshotId: true,
              },
            });

          if (!freshBooking) {
            throw new NotFoundException(
              'Booking not found',
            );
          }

          if (
            freshBooking.status !==
              BookingStatus.SUBMITTED &&
            freshBooking.status !==
              BookingStatus.MATCHING
          ) {
            throw new BadRequestException(
              'Booking is no longer available for matching',
            );
          }

          const activeOffer =
            await tx.assignmentAttempt.findFirst({
              where: {
                bookingId,
                status:
                  AssignmentAttemptStatus.OFFERED,
              },

              select: {
                id: true,
              },
            });

          if (activeOffer) {
            throw new BadRequestException(
              'This booking already has an active caretaker offer',
            );
          }

          const activeBookingReservation =
            await tx.caretakerReservation.findFirst({
              where: {
                bookingId,
                status:
                  ReservationStatus.ACTIVE,
                expiresAt: {
                  gt: now,
                },
              },

              select: {
                id: true,
              },
            });

          if (activeBookingReservation) {
            throw new BadRequestException(
              'This booking already has an active caretaker reservation',
            );
          }

          const reservationConflict =
            await tx.caretakerReservation.findFirst({
              where: {
                caretakerId,
                bookingId: {
                  not: bookingId,
                },
                status:
                  ReservationStatus.ACTIVE,
                expiresAt: {
                  gt: now,
                },
                scheduledStartAt: {
                  lt: scheduledEndAt,
                },
                scheduledEndAt: {
                  gt: scheduledStartAt,
                },
              },

              select: {
                id: true,
              },
            });

          if (reservationConflict) {
            throw new BadRequestException(
              'Caretaker became unavailable during matching',
            );
          }

          const assignmentConflict =
            await tx.caretakerAssignment.findFirst({
              where: {
                caretakerId,
                status:
                  AssignmentStatus.ACTIVE,
                scheduledStartAt: {
                  lt: scheduledEndAt,
                },
                scheduledEndAt: {
                  gt: scheduledStartAt,
                },
              },

              select: {
                id: true,
              },
            });

          if (assignmentConflict) {
            throw new BadRequestException(
              'Caretaker already has another assignment during this time',
            );
          }

          /*
           * Any older estimate for this booking is historical only.
           * It must not remain selectable/billable.
           */
          await tx.transportJourney.updateMany({
            where: {
              bookingId,
              purpose:
                TransportJourneyPurpose.MATCHING_QUOTE,
              status:
                TransportJourneyStatus.ESTIMATED,
            },

            data: {
              status:
                TransportJourneyStatus.REPLACED,
              replacedAt: now,
            },
          });

          const pricingMetadata =
            this.extractJourneyPricingSnapshot(
              transportJourney,
            );

          const persistedJourney =
            await tx.transportJourney.create({
              data: {
                bookingId,
                caretakerId,

                status:
                  TransportJourneyStatus.ESTIMATED,

                purpose:
                  TransportJourneyPurpose.MATCHING_QUOTE,

                billable: false,

                locationBasis:
                  TransportJourneyLocationBasis.GENERALIZED_CLIENT_LOCATION,

                totalDistanceMeters:
                  transportJourney.totalDistanceMeters,

                totalDurationSeconds:
                  transportJourney.totalDurationSeconds,

                totalTransportAmount:
                  selectedTransportAmount,

                finalLegDistanceMeters:
                  transportJourney.finalLegDistanceMeters,

                transferCount:
                  transportJourney.transferCount,

                routeProvider:
                  this.getJourneyRouteProvider(
                    transportJourney,
                  ),

                pricingPolicyId:
                  pricingMetadata.pricingPolicyId,

                pricingPolicyVersion:
                  pricingMetadata.pricingPolicyVersion,

                legs: {
                  create:
                    transportJourney.legs.map(
                      (leg) => ({
                        sequence: leg.sequence,
                        mode: leg.mode,

                        originLatitude:
                          leg.origin.latitude,
                        originLongitude:
                          leg.origin.longitude,

                        destinationLatitude:
                          leg.destination.latitude,
                        destinationLongitude:
                          leg.destination.longitude,

                        originTaxiNodeId:
                          leg.originTaxiNodeId ?? null,

                        destinationTaxiNodeId:
                          leg.destinationTaxiNodeId ?? null,

                        distanceMeters:
                          leg.distanceMeters,

                        durationSeconds:
                          leg.durationSeconds,

                        amount:
                          leg.amount,

                        routeProvider:
                          leg.routeProvider ?? null,

                        calculationDetails:
                          leg.calculationDetails
                            ? (leg.calculationDetails as Prisma.InputJsonValue)
                            : undefined,
                      }),
                    ),
                },
              },
            });

          const previousJourney =
            await tx.transportJourney.findFirst({
              where: {
                bookingId,
                id: {
                  not: persistedJourney.id,
                },
                purpose:
                  TransportJourneyPurpose.MATCHING_QUOTE,
                status:
                  TransportJourneyStatus.REPLACED,
                replacedByJourneyId: null,
              },

              orderBy: {
                calculatedAt: 'desc',
              },

              select: {
                id: true,
              },
            });

          if (previousJourney) {
            await tx.transportJourney.update({
              where: {
                id: previousJourney.id,
              },

              data: {
                replacedByJourneyId:
                  persistedJourney.id,
              },
            });
          }

          const snapshot =
            await this.pricingService.createSnapshotFromQuote(
              tx,
              careQuote,
              selectedTransportAmount,
            );

          const reservation =
            await tx.caretakerReservation.create({
              data: {
                bookingId,
                caretakerId,

                /*
                 * Intentionally null until the client confirms.
                 */
                assignmentAttemptId: null,

                scheduledStartAt,
                scheduledEndAt,

                expiresAt:
                  quoteExpiresAt,

                status:
                  ReservationStatus.ACTIVE,
              },
            });

          /*
           * Detaching an older snapshot is safe: the historical
           * PricingSnapshot row remains immutable in the database.
           */
          await tx.booking.update({
            where: {
              id: bookingId,
            },

            data: {
              status:
                BookingStatus.AWAITING_CLIENT_CONFIRMATION,

              pricingSnapshotId:
                snapshot.id,

              quoteExpiresAt,
              quoteConfirmedAt: null,
            },
          });

          return {
            snapshot,
            reservation,
            journey: persistedJourney,
          };
        },
      );

    return {
      success: true,
      quoted: true,
      offered: false,

      message:
        'Caretaker matched. Client confirmation is required before the caretaker is alerted.',

      data: {
        bookingId,
        bookingPublicCode:
          booking.publicCode,

        caretakerId,

        pricingSnapshotId:
          result.snapshot.id,

        currency:
          result.snapshot.currency,

        careAmount:
          careQuote.finalAmount,

        transportAmount:
          result.snapshot.transportAmount,

        estimatedTotalAmount:
          result.snapshot.finalAmount,

        requestedDurationMinutes:
          booking.requestedDurationMinutes,

        appliedHourlyRate:
          result.snapshot.appliedHourlyRate,

        quoteExpiresAt,

        quoteValiditySeconds:
          quoteSeconds,

        reservationId:
          result.reservation.id,

        transportJourneyId:
          result.journey.id,

        matching: {
          sequenceNumber,
          matchingRound,
          distanceMeters:
            distanceMeters ?? null,
          matchingScore:
            matchingScore ?? null,
          routeDurationSeconds:
            routeDurationSeconds ?? null,
          transportMode:
            transportMode ?? null,
          routeProvider:
            routeProvider ?? null,
          transportPreference:
            transportPreference ?? null,
          transportJourneyScore:
            transportJourneyScore ?? null,
        },
      },
    };
  }

  // =========================================================
  // CLIENT CONFIRMS PRICE QUOTE
  // Only now is the CT offer created and queued.
  // =========================================================

  async confirmClientQuote(
    userId: string,
    bookingId: string,
  ) {
    const now = new Date();

    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },

        include: {
          pricingSnapshot: true,

          reservations: {
            where: {
              status:
                ReservationStatus.ACTIVE,
            },

            orderBy: {
              createdAt: 'desc',
            },

            take: 1,
          },

          transportJourneys: {
            where: {
              purpose:
                TransportJourneyPurpose.MATCHING_QUOTE,
              status:
                TransportJourneyStatus.ESTIMATED,
            },

            orderBy: {
              calculatedAt: 'desc',
            },

            take: 1,
          },
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    if (booking.clientId !== userId) {
      throw new ForbiddenException(
        'This booking does not belong to you',
      );
    }

    if (
      booking.status !==
      BookingStatus.AWAITING_CLIENT_CONFIRMATION
    ) {
      throw new BadRequestException(
        'Booking is not awaiting client confirmation',
      );
    }

    if (
      !booking.quoteExpiresAt ||
      booking.quoteExpiresAt.getTime() <=
        now.getTime()
    ) {
      await this.expireClientQuote(
        booking.id,
      );

      /*
       * Immediately prepare another quote when possible.
       * The client must approve the replacement quote separately.
       */
      await this.offerNextCandidate(
        booking.id,
      );

      throw new BadRequestException(
        'The price quote expired. A new quote is being prepared.',
      );
    }

    if (!booking.pricingSnapshot) {
      throw new BadRequestException(
        'Booking price snapshot is missing',
      );
    }

    const reservation =
      booking.reservations[0];

    const transportJourney =
      booking.transportJourneys[0];

    if (
      !reservation ||
      reservation.expiresAt.getTime() <=
        now.getTime()
    ) {
      await this.expireClientQuote(
        booking.id,
      );

      await this.offerNextCandidate(
        booking.id,
      );

      throw new BadRequestException(
        'The caretaker reservation expired. A new quote is being prepared.',
      );
    }

    if (
      !transportJourney ||
      transportJourney.caretakerId !==
        reservation.caretakerId
    ) {
      throw new BadRequestException(
        'The matched caretaker transport quote is unavailable',
      );
    }

    /*
     * CT offer validity starts only after client confirmation.
     * Existing business rule remains:
     * NOW / SOON = 2 minutes, SCHEDULED = 30 minutes.
     */
    const responseSeconds =
      booking.bookingMode ===
      BookingMode.SCHEDULED
        ? 30 * 60
        : 2 * 60;

    const offerExpiresAt =
      new Date(
        now.getTime() +
          responseSeconds * 1000,
      );

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const freshBooking =
            await tx.booking.findUnique({
              where: {
                id: booking.id,
              },

              select: {
                status: true,
                quoteExpiresAt: true,
              },
            });

          if (
            !freshBooking ||
            freshBooking.status !==
              BookingStatus.AWAITING_CLIENT_CONFIRMATION
          ) {
            throw new BadRequestException(
              'Booking quote is no longer available for confirmation',
            );
          }

          if (
            !freshBooking.quoteExpiresAt ||
            freshBooking.quoteExpiresAt.getTime() <=
              Date.now()
          ) {
            throw new BadRequestException(
              'Booking quote has expired',
            );
          }

          const activeReservation =
            await tx.caretakerReservation.findUnique({
              where: {
                id: reservation.id,
              },
            });

          if (
            !activeReservation ||
            activeReservation.status !==
              ReservationStatus.ACTIVE ||
            activeReservation.expiresAt.getTime() <=
              Date.now()
          ) {
            throw new BadRequestException(
              'Caretaker reservation is no longer active',
            );
          }

          const existingOffer =
            await tx.assignmentAttempt.findFirst({
              where: {
                bookingId: booking.id,
                status:
                  AssignmentAttemptStatus.OFFERED,
              },

              select: {
                id: true,
              },
            });

          if (existingOffer) {
            throw new BadRequestException(
              'This booking already has an active caretaker offer',
            );
          }

          const previousMaxSequence =
            await tx.assignmentAttempt.aggregate({
              where: {
                bookingId:
                  booking.id,
              },

              _max: {
                sequenceNumber: true,
              },
            });

          const sequenceNumber =
            (previousMaxSequence._max
              .sequenceNumber ?? 0) + 1;

          const matchingRound =
            transportJourney.totalDistanceMeters <=
            10 * 1000
              ? 1
              : transportJourney.totalDistanceMeters <=
                  25 * 1000
                ? 2
                : 3;

          const attempt =
            await tx.assignmentAttempt.create({
              data: {
                bookingId:
                  booking.id,

                caretakerId:
                  reservation.caretakerId,

                sequenceNumber,
                matchingRound,

                status:
                  AssignmentAttemptStatus.OFFERED,

                expiresAt:
                  offerExpiresAt,

                distanceMeters:
                  transportJourney.totalDistanceMeters,

                estimatedTravelMinutes:
                  Math.ceil(
                    transportJourney.totalDurationSeconds /
                      60,
                  ),

                transportJourneyId:
                  transportJourney.id,

                matchingDetails: {
                  algorithmVersion:
                    'matching-v2-client-confirmation',

                  source:
                    'client-confirmed-price-quote',

                  transportPreference:
                    booking.transportPreference,

                  transportAmount:
                    transportJourney.totalTransportAmount,

                  pricingSnapshotId:
                    booking.pricingSnapshot!.id,

                  estimatedTotalAmount:
                    booking.pricingSnapshot!.finalAmount,

                  quoteConfirmedAt:
                    now.toISOString(),
                },
              },
            });

          await tx.caretakerReservation.update({
            where: {
              id:
                reservation.id,
            },

            data: {
              assignmentAttemptId:
                attempt.id,

              /*
               * Reservation now follows the CT response window.
               */
              expiresAt:
                offerExpiresAt,
            },
          });

          await tx.booking.update({
            where: {
              id:
                booking.id,
            },

            data: {
              status:
                BookingStatus.MATCHING,

              quoteConfirmedAt:
                now,
            },
          });

          return {
            attempt,
            sequenceNumber,
            matchingRound,
          };
        },
      );

    await this.matchingQueue
      .scheduleOfferTimeout(
        result.attempt.id,
        booking.id,
        offerExpiresAt,
      );

    return {
      success: true,

      message:
        'Booking price confirmed. The caretaker has now been alerted.',

      data: {
        bookingId:
          booking.id,

        bookingPublicCode:
          booking.publicCode,

        pricingSnapshotId:
          booking.pricingSnapshot.id,

        currency:
          booking.pricingSnapshot.currency,

        careAmount:
          booking.pricingSnapshot.finalAmount -
          booking.pricingSnapshot.transportAmount,

        transportAmount:
          booking.pricingSnapshot.transportAmount,

        estimatedTotalAmount:
          booking.pricingSnapshot.finalAmount,

        quoteConfirmedAt:
          now,

        assignmentAttemptId:
          result.attempt.id,

        caretakerId:
          reservation.caretakerId,

        offerExpiresAt,

        responseWindowSeconds:
          responseSeconds,
      },
    };
  }

  // =========================================================
  // EXPIRE CLIENT QUOTE
  // =========================================================

  private async expireClientQuote(
    bookingId: string,
  ) {
    const now = new Date();

    return this.prisma.$transaction(
      async (tx) => {
        const booking =
          await tx.booking.findUnique({
            where: {
              id: bookingId,
            },

            select: {
              id: true,
              status: true,
            },
          });

        if (
          !booking ||
          booking.status !==
            BookingStatus.AWAITING_CLIENT_CONFIRMATION
        ) {
          return false;
        }

        await tx.caretakerReservation.updateMany({
          where: {
            bookingId,
            status:
              ReservationStatus.ACTIVE,
            assignmentAttemptId: null,
          },

          data: {
            status:
              ReservationStatus.EXPIRED,
            releasedAt: now,
          },
        });

        await tx.transportJourney.updateMany({
          where: {
            bookingId,
            purpose:
              TransportJourneyPurpose.MATCHING_QUOTE,
            status:
              TransportJourneyStatus.ESTIMATED,
          },

          data: {
            status:
              TransportJourneyStatus.REPLACED,
            replacedAt: now,
          },
        });

        await tx.booking.update({
          where: {
            id: bookingId,
          },

          data: {
            status:
              BookingStatus.MATCHING,

            /*
             * The old snapshot remains as immutable history but is
             * detached from the booking because it was not accepted.
             */
            pricingSnapshotId: null,
            quoteExpiresAt: null,
            quoteConfirmedAt: null,
          },
        });

        return true;
      },
    );
  }

  async processExpiredClientQuotes() {
    const now = new Date();

    const expired =
      await this.prisma.booking.findMany({
        where: {
          status:
            BookingStatus.AWAITING_CLIENT_CONFIRMATION,

          quoteExpiresAt: {
            lte: now,
          },
        },

        select: {
          id: true,
        },

        take: 100,
      });

    const results = [];

    for (const booking of expired) {
      const expiredQuote =
        await this.expireClientQuote(
          booking.id,
        );

      if (!expiredQuote) {
        continue;
      }

      const next =
        await this.offerNextCandidate(
          booking.id,
        );

      results.push({
        bookingId:
          booking.id,
        next,
      });
    }

    return {
      success: true,
      data: {
        expiredCount:
          results.length,
        results,
      },
    };
  }

  // =========================================================
  // EXPIRE ONE OFFER
  // =========================================================

  private async expireAttempt(
    attemptId: string,
  ) {
    const now = new Date();

    return this.prisma.$transaction(
      async (tx) => {
        const attempt =
          await tx.assignmentAttempt.findUnique({
            where: {
              id: attemptId,
            },

            include: {
              reservation: true,
            },
          });

        if (!attempt) {
          return null;
        }

        /*
         * Another process may already have
         * accepted/declined/timed it out.
         */
        if (
          attempt.status !==
          AssignmentAttemptStatus.OFFERED
        ) {
          return attempt;
        }

        await tx.assignmentAttempt.update({
          where: {
            id:
              attempt.id,
          },

          data: {
            status:
              AssignmentAttemptStatus.TIMED_OUT,

            respondedAt:
              now,
          },
        });

        if (attempt.transportJourneyId) {
          await tx.transportJourney.updateMany({
            where: {
              id: attempt.transportJourneyId,
              status:
                TransportJourneyStatus.ESTIMATED,
            },

            data: {
              status:
                TransportJourneyStatus.REPLACED,
              replacedAt: now,
            },
          });
        }

        if (
          attempt.reservation &&
          attempt.reservation.status ===
            ReservationStatus.ACTIVE
        ) {
          await tx.caretakerReservation.update({
            where: {
              id:
                attempt.reservation.id,
            },

            data: {
              status:
                ReservationStatus.EXPIRED,

              releasedAt:
                now,
            },
          });
        }

        return attempt;
      },
    );
  }

  // =========================================================
  // HELPERS
  // =========================================================

  private async getCaretakerForUser(
    userId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },

        select: {
          id: true,
          publicCode: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return caretaker;
  }

  private extractJourneyPricingSnapshot(
    journey: PlannedTransportJourney,
  ): {
    pricingPolicyId: string | null;
    pricingPolicyVersion: number | null;
  } {
    for (const leg of journey.legs) {
      const details = leg.calculationDetails;

      if (!details) {
        continue;
      }

      const rawPolicyId =
        details['pricingPolicyId'];

      const rawPolicyVersion =
        details['pricingPolicyVersion'];

      if (
        typeof rawPolicyId === 'string' &&
        typeof rawPolicyVersion === 'number'
      ) {
        return {
          pricingPolicyId: rawPolicyId,
          pricingPolicyVersion:
            rawPolicyVersion,
        };
      }
    }

    return {
      pricingPolicyId: null,
      pricingPolicyVersion: null,
    };
  }

  private getJourneyRouteProvider(
    journey: PlannedTransportJourney,
  ): string | null {
    const providers = Array.from(
      new Set(
        journey.legs
          .map((leg) => leg.routeProvider)
          .filter(
            (provider): provider is string =>
              Boolean(provider),
          ),
      ),
    );

    return providers.length > 0
      ? providers.join('+')
      : null;
  }

  private generateSessionPublicCode() {
    return `SS-${randomBytes(4)
      .toString('hex')
      .toUpperCase()}`;
  }

  private calculateScheduledEnd(
    scheduledStartAt: Date,
    durationMinutes: number,
  ) {
    return new Date(
      scheduledStartAt.getTime() +
        durationMinutes *
          60 *
          1000,
    );
  }
}