import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AssignmentStatus,
  BookingStatus,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  CareCircleAuthorizationService,
} from './care-circle-authorization.service';

@Injectable()
export class CareCircleRetentionService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly authorization:
      CareCircleAuthorizationService,
  ) {}

  async listCareAgainSuggestions(
    userId: string,
  ) {
    const bookings =
      await this.prisma.booking.findMany({
        where: {
          ...this.authorization
            .bookingAccessWhere(
              userId,
            ),
          status:
            BookingStatus.COMPLETED,
          careRecipientId: {
            not: null,
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
        take: 20,
        include: {
          careRecipient: true,
          serviceLocation: true,
          activities: {
            where: {
              removedAt: null,
            },
            orderBy: {
              sortOrder: 'asc',
            },
          },
          assignments: {
            where: {
              status: {
                in: [
                  AssignmentStatus.ACTIVE,
                  AssignmentStatus.COMPLETED,
                ],
              },
            },
            orderBy: {
              assignedAt: 'desc',
            },
            take: 1,
            include: {
              caretaker: {
                select: {
                  id: true,
                  publicCode: true,
                  operationalStatus: true,
                  rating: true,
                  totalJobs: true,
                  user: {
                    select: {
                      firstName: true,
                      lastName: true,
                      profilePhoto: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

    const favourites =
      await this.prisma
        .clientFavouriteCaretaker
        .findMany({
          where: {
            clientId: userId,
          },
          select: {
            caretakerId: true,
          },
        });

    const favouriteIds =
      new Set(
        favourites.map(
          item => item.caretakerId,
        ),
      );

    return {
      success: true,
      data: bookings.map(booking => {
        const assignment =
          booking.assignments[0];

        return {
          bookingId: booking.id,
          completedAt:
            booking.updatedAt,
          serviceType:
            booking.serviceType,
          requestedDurationMinutes:
            booking.requestedDurationMinutes,
          careRecipient:
            booking.careRecipient,
          caretaker:
            assignment?.caretaker
              ? {
                  id:
                    assignment
                      .caretaker.id,
                  publicCode:
                    assignment
                      .caretaker
                      .publicCode,
                  firstName:
                    assignment
                      .caretaker.user
                      .firstName,
                  lastInitial:
                    assignment
                      .caretaker.user
                      .lastName
                      ? `${assignment.caretaker.user.lastName
                          .slice(0, 1)
                          .toUpperCase()}.`
                      : null,
                  profilePhoto:
                    assignment
                      .caretaker.user
                      .profilePhoto,
                  rating:
                    assignment
                      .caretaker.rating,
                  totalJobs:
                    assignment
                      .caretaker.totalJobs,
                  isFavourite:
                    favouriteIds.has(
                      assignment
                        .caretaker.id,
                    ),
                }
              : null,
          activities:
            booking.activities.map(
              activity => ({
                title:
                  activity.title,
                description:
                  activity.description,
              }),
            ),
        };
      }),
    };
  }

  async getBookAgainPrefill(
    userId: string,
    bookingId: string,
  ) {
    await this.authorization
      .requireBookingAccess(
        userId,
        bookingId,
      );

    const booking =
      await this.prisma.booking
        .findUnique({
          where: {
            id: bookingId,
          },
          include: {
            careRecipient: true,
            serviceLocation: true,
            activities: {
              where: {
                removedAt: null,
              },
              orderBy: {
                sortOrder: 'asc',
              },
            },
            assignments: {
              where: {
                status: {
                  in: [
                    AssignmentStatus.ACTIVE,
                    AssignmentStatus.COMPLETED,
                  ],
                },
              },
              orderBy: {
                assignedAt: 'desc',
              },
              take: 1,
              select: {
                caretakerId: true,
              },
            },
          },
        });

    if (!booking) {
      throw new NotFoundException({
        code:
          'BOOKING_NOT_FOUND',
        message:
          'We could not find this booking.',
      });
    }

    if (
      booking.status !==
      BookingStatus.COMPLETED
    ) {
      throw new BadRequestException({
        code:
          'BOOK_AGAIN_NOT_AVAILABLE',
        message:
          'Book Again is available after completed care.',
      });
    }

    if (!booking.careRecipient) {
      throw new BadRequestException({
        code:
          'CARE_RECIPIENT_REQUIRED',
        message:
          'This completed booking is not linked to a reusable care recipient.',
      });
    }

    /*
     * IMPORTANT:
     * Return location VALUES, never serviceLocationId.
     * Mobile creates a fresh booking session and the acting
     * Client creates/chooses their own ServiceLocation.
     * This prevents historical location mutation.
     */
    return {
      success: true,
      data: {
        sourceBookingId:
          booking.id,
        careRecipientId:
          booking.careRecipient.id,
        serviceType:
          booking.serviceType,
        requestedDurationMinutes:
          booking.requestedDurationMinutes,
        preferredCaretakerId:
          booking.assignments[0]
            ?.caretakerId ?? null,
        location: {
          label:
            booking.serviceLocation
              .label,
          addressText:
            booking.serviceLocation
              .addressText,
          city:
            booking.serviceLocation
              .city,
          district:
            booking.serviceLocation
              .district,
          region:
            booking.serviceLocation
              .region,
          country:
            booking.serviceLocation
              .country,
          latitude:
            booking.serviceLocation
              .latitude,
          longitude:
            booking.serviceLocation
              .longitude,
          providerPlaceId:
            booking.serviceLocation
              .providerPlaceId,
        },
        activities:
          booking.activities.map(
            activity => ({
              title:
                activity.title,
              description:
                activity.description,
            }),
          ),
      },
    };
  }

  async favouriteCaretaker(
    userId: string,
    caretakerId: string,
  ) {
    const eligible =
      await this.prisma.booking
        .findFirst({
          where: {
            ...this.authorization
              .bookingAccessWhere(
                userId,
              ),
            status:
              BookingStatus.COMPLETED,
            assignments: {
              some: {
                caretakerId,
                status: {
                  in: [
                    AssignmentStatus.ACTIVE,
                    AssignmentStatus.COMPLETED,
                  ],
                },
              },
            },
          },
          select: {
            id: true,
          },
        });

    if (!eligible) {
      throw new BadRequestException({
        code:
          'FAVOURITE_NOT_ELIGIBLE',
        message:
          'You can favourite a Caretaker after completed care for someone you support.',
      });
    }

    const favourite =
      await this.prisma
        .clientFavouriteCaretaker
        .upsert({
          where: {
            clientId_caretakerId: {
              clientId: userId,
              caretakerId,
            },
          },
          create: {
            clientId: userId,
            caretakerId,
          },
          update: {},
        });

    return {
      success: true,
      message:
        'Caretaker added to favourites.',
      data: favourite,
    };
  }

  async removeFavourite(
    userId: string,
    caretakerId: string,
  ) {
    await this.prisma
      .clientFavouriteCaretaker
      .deleteMany({
        where: {
          clientId: userId,
          caretakerId,
        },
      });

    return {
      success: true,
      message:
        'Caretaker removed from favourites.',
    };
  }

  async listFavourites(
    userId: string,
  ) {
    const favourites =
      await this.prisma
        .clientFavouriteCaretaker
        .findMany({
          where: {
            clientId: userId,
          },
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            caretaker: {
              select: {
                id: true,
                publicCode: true,
                operationalStatus: true,
                availabilityStatus: true,
                rating: true,
                totalJobs: true,
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                    profilePhoto: true,
                  },
                },
              },
            },
          },
        });

    return {
      success: true,
      data:
        favourites.map(item => ({
          id: item.id,
          createdAt:
            item.createdAt,
          caretaker: {
            id:
              item.caretaker.id,
            publicCode:
              item.caretaker
                .publicCode,
            firstName:
              item.caretaker.user
                .firstName,
            lastInitial:
              item.caretaker.user
                .lastName
                ? `${item.caretaker.user.lastName
                    .slice(0, 1)
                    .toUpperCase()}.`
                : null,
            profilePhoto:
              item.caretaker.user
                .profilePhoto,
            operationalStatus:
              item.caretaker
                .operationalStatus,
            availabilityStatus:
              item.caretaker
                .availabilityStatus,
            rating:
              item.caretaker.rating,
            totalJobs:
              item.caretaker
                .totalJobs,
          },
        })),
    };
  }
}
