import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  BookingActivitySource,
  BookingMode,
  BookingStatus,
  MatchingPreference,
  ServiceType,
  TransportPreference,
} from '@prisma/client';

import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { MatchingService } from '../matching/matching.service';

import { CreateBookingDto } from './dto/create-booking.dto';

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchingService: MatchingService,
  ) {}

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
        'Service location not found',
      );
    }

    if (serviceLocation.ownerId !== userId) {
      throw new ForbiddenException(
        'You cannot use this service location',
      );
    }

    if (
      dto.serviceType !== ServiceType.HOME_CARE
    ) {
      if (!dto.careRecipientId) {
        throw new BadRequestException(
          'A care recipient is required for this service',
        );
      }

      const recipient =
        await this.prisma.careRecipient.findFirst({
          where: {
            id: dto.careRecipientId,
            clientId: userId,
            isActive: true,
            deletedAt: null,
          },
        });

      if (!recipient) {
        throw new BadRequestException(
          'Invalid or inactive care recipient',
        );
      }
    }

    if (
      dto.serviceType === ServiceType.HOME_CARE &&
      dto.careRecipientId
    ) {
      const recipient =
        await this.prisma.careRecipient.findFirst({
          where: {
            id: dto.careRecipientId,
            clientId: userId,
            isActive: true,
            deletedAt: null,
          },
        });

      if (!recipient) {
        throw new BadRequestException(
          'Invalid care recipient',
        );
      }
    }

    const requestedStartAt =
      this.resolveRequestedStartTime(
        dto.bookingMode,
        dto.requestedStartAt,
      );

    const requestedDurationMinutes =
      dto.requestedDurationHours * 60;

    let matchingPreference: MatchingPreference =
      MatchingPreference.AUTOMATIC;

    if (dto.preferredCaretakerId) {
      await this.assertPreferredCaretakerEligible(
        dto.preferredCaretakerId,
        dto.serviceType,
      );

      matchingPreference =
        MatchingPreference.SPECIFIC_CT;
    }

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
     * IMPORTANT:
     * Do not create a PricingSnapshot here.
     *
     * The client-facing immutable quote must include both the care
     * amount and the transport amount. Transport is known only after
     * matching has selected a viable caretaker journey.
     *
     * MatchingService therefore creates and attaches the complete
     * PricingSnapshot when it prepares the client confirmation quote.
     */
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

                matchingPreference,

                transportPreference:
                  dto.transportPreference ??
                  TransportPreference.BEST_AVAILABLE,

                preferredCaretakerId:
                  dto.preferredCaretakerId,

                careRecipientId:
                  dto.careRecipientId,

                requestedStartAt,

                requestedDurationMinutes,

                serviceLocationId:
                  dto.serviceLocationId,

                specialInstructions:
                  dto.notes?.trim(),

                status:
                  BookingStatus.SUBMITTED,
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
        'Booking could not be created',
      );
    }

    /*
     * Matching runs after the booking transaction commits.
     * It may place the booking in AWAITING_CLIENT_CONFIRMATION and
     * attach the care + transport PricingSnapshot.
     */
    const matchingResult =
      await this.matchingService.startMatching(
        booking.id,
      );

    /*
     * Reload after matching so the create-booking response contains
     * the authoritative current status, quote timestamps and pricing
     * snapshot rather than the pre-matching SUBMITTED copy.
     */
    const refreshed =
      await this.prisma.booking.findFirst({
        where: {
          id: booking.id,
          clientId: userId,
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
      });

    return {
      success: true,

      message:
        matchingResult?.quoted
          ? 'Caretaker matched. Review and confirm the estimated total before the caretaker is alerted.'
          : 'Booking submitted and matching started successfully',

      data: {
        booking:
          refreshed ?? booking,
        matching:
          matchingResult,
      },
    };
  }

  async listMyBookings(userId: string) {
    const bookings =
      await this.prisma.booking.findMany({
        where: {
          clientId: userId,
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
    const booking =
      await this.prisma.booking.findFirst({
        where: {
          id: bookingId,
          clientId: userId,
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

    return {
      success: true,
      data: booking,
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

  private async assertPreferredCaretakerEligible(
    caretakerId: string,
    serviceType: ServiceType,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          id: caretakerId,
        },

        include: {
          services: {
            where: {
              serviceType,
              active: true,
            },
          },
        },
      });

    if (!caretaker) {
      throw new BadRequestException(
        'Selected caretaker does not exist',
      );
    }

    if (
      caretaker.services.length === 0
    ) {
      throw new BadRequestException(
        'Selected caretaker is not approved for this service',
      );
    }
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
}
