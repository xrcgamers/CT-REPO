import {
  BadRequestException,
ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../database/prisma.service';
import {
  AvailabilityStatus,
  BookingStatus,
  CaretakerStatus,
  ServiceType,
  UserStatus,
} from '@prisma/client';

import { CareCircleAuthorizationService } from '../care-circle/care-circle-authorization.service';
import { haversineDistanceMeters } from '../matching/geo.util';
import { CreateCareRecipientDto } from './dto/create-care-recipient.dto';
import { UpdateCareRecipientDto } from './dto/update-care-recipient.dto';
import { CreateServiceLocationDto } from './dto/create-service-location.dto';
import { UpdateServiceLocationDto } from './dto/update-service-location.dto';

@Injectable()
export class ClientService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly careCircleAuthorization: CareCircleAuthorizationService,
  ) {}

  private formatDistanceLabel(
  distanceMeters: number,
) {
  if (distanceMeters < 1000) {
    return 'Less than 1 km away';
  }

  const km =
    Math.round(
      distanceMeters / 1000,
    );

  if (km <= 5) {
    return `About ${km} km away`;
  }

  if (km <= 10) {
    return 'About 5–10 km away';
  }

  if (km <= 25) {
    return 'About 10–25 km away';
  }

  return 'About 25–50 km away';
}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        profilePhoto: true,
        bio: true,
        preferredLanguage: true,
        emailVerified: true,
        phoneVerified: true,
        status: true,
        createdAt: true,
        clientProfile: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Client not found');
    }

    return {
      success: true,
      data: user,
    };
  }

  async listCareRecipients(userId: string) {
    const recipients =
      await this.prisma.careRecipient.findMany({
        where: {
          deletedAt: null,
          ...this.careCircleAuthorization.recipientAccessWhere(userId),
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    return {
      success: true,
      data: recipients,
    };
  }

  async findNearbyCaretakers(
  userId: string,
  serviceType: ServiceType,
  latitude: number,
  longitude: number,
) {
  const client =
    await this.prisma.user.findUnique({
      where: {
        id: userId,
      },

      select: {
        id: true,
        role: true,
        status: true,
      },
    });

  if (!client) {
    throw new NotFoundException(
      'Client account not found',
    );
  }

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
      },

      select: {
        id: true,
        publicCode: true,

        rating: true,
        totalRatings: true,
        totalJobs: true,
        yearsOfExperience: true,
        professionalBio: true,
        availabilityStatus: true,

        currentLatitude: true,
        currentLongitude: true,

        user: {
          select: {
            firstName: true,
            profilePhoto: true,
          },
        },

        services: {
          where: {
            serviceType,
            active: true,
          },

          select: {
            serviceType: true,
          },
        },
      },

      take: 100,
    });

  const results =
    caretakers
      .filter(
        (caretaker) =>
          caretaker.currentLatitude !== null &&
          caretaker.currentLongitude !== null,
      )
      .map((caretaker) => {
        const distanceMeters =
          haversineDistanceMeters(
            latitude,
            longitude,
            caretaker.currentLatitude!,
            caretaker.currentLongitude!,
          );

        /*
         * Client must not receive the CT's
         * exact operational GPS coordinates.
         *
         * We blur the location to roughly
         * neighbourhood-level precision.
         */
        const generalizedLatitude =
          Number(
            caretaker.currentLatitude!
              .toFixed(2),
          );

        const generalizedLongitude =
          Number(
            caretaker.currentLongitude!
              .toFixed(2),
          );

        return {
          caretakerId:
            caretaker.id,

          publicCode:
            caretaker.publicCode,

          firstName:
            caretaker.user.firstName,

          profilePhoto:
            caretaker.user.profilePhoto,

          rating:
            caretaker.rating,

          totalRatings:
            caretaker.totalRatings,

          totalJobs:
            caretaker.totalJobs,

          yearsOfExperience:
            caretaker.yearsOfExperience,

          professionalBio:
            caretaker.professionalBio,

          availabilityStatus:
            caretaker.availabilityStatus,

          /*
           * This means CareTake has activated this Caretaker and
           * approved the requested service. It is intentionally not
           * a claim that every private verification document is public.
           */
          verificationStatus:
            'CARETAKE_APPROVED',

          distanceMeters,

          distanceLabel:
            this.formatDistanceLabel(
              distanceMeters,
            ),

          approximateLocation: {
            latitude:
              generalizedLatitude,

            longitude:
              generalizedLongitude,
          },
        };
      })
      .filter(
        (caretaker) =>
          caretaker.distanceMeters <=
          50_000,
      )
      .sort(
        (a, b) =>
          a.distanceMeters -
          b.distanceMeters,
      )
      .slice(0, 30);

  return {
    success: true,

    data: {
      serviceType,

      count:
        results.length,

      caretakers:
        results,
    },
  };
}

  async createCareRecipient(
    userId: string,
    dto: CreateCareRecipientDto,
  ) {
    const firstName =
      dto.firstName.trim();

    const lastName =
      dto.lastName?.trim() || null;

    const dateOfBirth =
      dto.dateOfBirth
        ? new Date(dto.dateOfBirth)
        : null;

    /*
     * A name by itself is not a safe identity key.
     * Only automatically reuse an existing direct-client
     * recipient when DOB is also supplied and agrees.
     */
    if (dateOfBirth) {
      const existing =
        await this.prisma.careRecipient.findMany({
          where: {
            clientId: userId,
            deletedAt: null,
            dateOfBirth,
          },
          orderBy: {
            updatedAt: 'desc',
          },
        });

      const normalizedFirst =
        firstName.toLocaleLowerCase();

      const normalizedLast =
        (lastName ?? '')
          .toLocaleLowerCase();

      const duplicate =
        existing.find(
          item =>
            item.firstName
              .trim()
              .toLocaleLowerCase() ===
              normalizedFirst &&
            (item.lastName ?? '')
              .trim()
              .toLocaleLowerCase() ===
              normalizedLast,
        );

      if (duplicate) {
        return {
          success: true,
          message:
            'Existing care recipient reused',
          data: duplicate,
        };
      }
    }

    const recipient =
      await this.prisma.careRecipient.create({
        data: {
          clientId: userId,
          firstName,
          lastName:
            lastName ?? undefined,
          dateOfBirth:
            dateOfBirth ?? undefined,
          gender: dto.gender,
          relationship:
            dto.relationship?.trim(),
          medicalNotes:
            dto.medicalNotes?.trim(),
          allergies:
            dto.allergies?.trim(),
          emergencyInstructions:
            dto.emergencyInstructions?.trim(),
          specialNeeds:
            dto.specialNeeds?.trim(),
          isActive:
            dto.isActive ?? true,
        },
      });

    return {
      success: true,
      message:
        'Care recipient created successfully',
      data: recipient,
    };
  }

  async updateCareRecipient(
    userId: string,
    recipientId: string,
    dto: UpdateCareRecipientDto,
  ) {
    await this.careCircleAuthorization.requireRecipientAccess(
      userId,
      recipientId,
    );

    const recipient =
      await this.prisma.careRecipient.update({
        where: {
          id: recipientId,
        },
        data: {
          firstName: dto.firstName?.trim(),

          lastName:
            dto.lastName !== undefined
              ? dto.lastName.trim()
              : undefined,

          dateOfBirth:
            dto.dateOfBirth !== undefined
              ? new Date(dto.dateOfBirth)
              : undefined,

          gender: dto.gender,

          relationship:
            dto.relationship !== undefined
              ? dto.relationship.trim()
              : undefined,

          medicalNotes:
            dto.medicalNotes !== undefined
              ? dto.medicalNotes.trim()
              : undefined,

          allergies:
            dto.allergies !== undefined
              ? dto.allergies.trim()
              : undefined,

          emergencyInstructions:
            dto.emergencyInstructions !== undefined
              ? dto.emergencyInstructions.trim()
              : undefined,

          specialNeeds:
            dto.specialNeeds !== undefined
              ? dto.specialNeeds.trim()
              : undefined,

          isActive: dto.isActive,
        },
      });

    return {
      success: true,
      message: 'Care recipient updated successfully',
      data: recipient,
    };
  }

  async deleteCareRecipient(
    userId: string,
    recipientId: string,
  ) {
    const recipient = await this.prisma.careRecipient.findFirst({
      where: {
        id: recipientId,
        clientId: userId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!recipient) {
      throw new NotFoundException('Care recipient not found');
    }

    await this.prisma.careRecipient.update({
      where: { id: recipientId },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    return {
      success: true,
      message: 'Care recipient removed from your list.',
    };
  }

  async listServiceLocations(userId: string) {
    const locations =
      await this.prisma.serviceLocation.findMany({
        where: {
          ownerId: userId,
          active: true,
        },
        select: {
          id: true,
          label: true,
          addressText: true,
          city: true,
          district: true,
          region: true,
          country: true,
          latitude: true,
          longitude: true,
          providerPlaceId: true,
          serviceRegionId: true,
          buildingName: true,
          apartmentNumber: true,
          landmark: true,
          accessInstructions: true,
          isDefault: true,
          active: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [
          {
            isDefault: 'desc',
          },
          {
            updatedAt: 'desc',
          },
        ],
      });

    return {
      success: true,
      data: locations,
    };
  }

  async createServiceLocation(
    userId: string,
    dto: CreateServiceLocationDto,
  ) {
    const clean = (value?: string) =>
      value?.trim() || undefined;

    const normalizedAddressKey = [
      dto.addressText,
      dto.buildingName,
      dto.apartmentNumber,
    ]
      .map((value) =>
        (value ?? '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter(Boolean)
      .join('|');

    if (!dto.allowDuplicate) {
      const duplicate =
        await this.prisma.serviceLocation.findFirst({
          where: {
            ownerId: userId,
            active: true,
            OR: [
              ...(dto.providerPlaceId
                ? [
                    {
                      providerPlaceId:
                        dto.providerPlaceId.trim(),
                    },
                  ]
                : []),
              ...(normalizedAddressKey
                ? [
                    {
                      normalizedAddressKey,
                    },
                  ]
                : []),
            ],
          },
          select: {
            id: true,
            label: true,
            addressText: true,
          },
        });

      if (duplicate) {
        throw new BadRequestException({
          code: 'SAVED_LOCATION_DUPLICATE',
          message:
            'You may already have this place saved.',
          existingLocation: duplicate,
        });
      }
    }

    const location =
      await this.prisma.$transaction(
        async (tx) => {
          if (dto.isDefault) {
            await tx.serviceLocation.updateMany({
              where: {
                ownerId: userId,
                active: true,
                isDefault: true,
              },
              data: {
                isDefault: false,
              },
            });
          }

          return tx.serviceLocation.create({
            data: {
              ownerId: userId,
              label: clean(dto.label),
              addressText:
                dto.addressText.trim(),
              city: clean(dto.city),
              district: clean(dto.district),
              region: clean(dto.region),
              country:
                clean(dto.country) ?? 'Uganda',
              latitude: dto.latitude,
              longitude: dto.longitude,
              providerPlaceId:
                clean(dto.providerPlaceId),
              buildingName:
                clean(dto.buildingName),
              apartmentNumber:
                clean(dto.apartmentNumber),
              landmark:
                clean(dto.landmark),
              accessInstructions:
                clean(dto.accessInstructions),
              normalizedAddressKey:
                normalizedAddressKey || null,
              isDefault:
                dto.isDefault ?? false,
              active: true,
              archivedAt: null,
            },
          });
        },
      );

    return {
      success: true,
      message: 'Saved place added',
      data: location,
    };
  }

  async updateServiceLocation(
    userId: string,
    locationId: string,
    dto: UpdateServiceLocationDto,
  ) {
    await this.assertLocationOwnership(
      userId,
      locationId,
    );

    const current =
      await this.prisma.serviceLocation.findUnique({
        where: {
          id: locationId,
        },
      });

    if (!current) {
      throw new BadRequestException(
        'Saved place was not found',
      );
    }

    const clean = (value?: string | null) =>
      value === null
        ? undefined
        : value?.trim() || undefined;

    const nextAddress =
      dto.addressText !== undefined
        ? dto.addressText.trim()
        : current.addressText;

    const nextBuilding =
      dto.buildingName !== undefined
        ? dto.buildingName.trim()
        : current.buildingName ?? '';

    const nextApartment =
      dto.apartmentNumber !== undefined
        ? dto.apartmentNumber.trim()
        : current.apartmentNumber ?? '';

    const normalizedAddressKey = [
      nextAddress,
      nextBuilding,
      nextApartment,
    ]
      .map((value) =>
        (value ?? '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter(Boolean)
      .join('|');

    if (!dto.allowDuplicate) {
      const nextProviderPlaceId =
        dto.providerPlaceId !== undefined
          ? dto.providerPlaceId.trim()
          : current.providerPlaceId;

      const duplicate =
        await this.prisma.serviceLocation.findFirst({
          where: {
            ownerId: userId,
            active: true,
            id: {
              not: locationId,
            },
            OR: [
              ...(nextProviderPlaceId
                ? [
                    {
                      providerPlaceId:
                        nextProviderPlaceId,
                    },
                  ]
                : []),
              ...(normalizedAddressKey
                ? [
                    {
                      normalizedAddressKey,
                    },
                  ]
                : []),
            ],
          },
          select: {
            id: true,
            label: true,
            addressText: true,
          },
        });

      if (duplicate) {
        throw new BadRequestException({
          code: 'SAVED_LOCATION_DUPLICATE',
          message:
            'You may already have this place saved.',
          existingLocation: duplicate,
        });
      }
    }

    const location =
      await this.prisma.$transaction(
        async (tx) => {
          if (dto.isDefault === true) {
            await tx.serviceLocation.updateMany({
              where: {
                ownerId: userId,
                active: true,
                isDefault: true,
                id: {
                  not: locationId,
                },
              },
              data: {
                isDefault: false,
              },
            });
          }

          return tx.serviceLocation.update({
            where: {
              id: locationId,
            },
            data: {
              label:
                dto.label !== undefined
                  ? clean(dto.label) ?? null
                  : undefined,
              addressText:
                dto.addressText !== undefined
                  ? dto.addressText.trim()
                  : undefined,
              city:
                dto.city !== undefined
                  ? clean(dto.city) ?? null
                  : undefined,
              district:
                dto.district !== undefined
                  ? clean(dto.district) ?? null
                  : undefined,
              region:
                dto.region !== undefined
                  ? clean(dto.region) ?? null
                  : undefined,
              country:
                dto.country !== undefined
                  ? clean(dto.country) ?? 'Uganda'
                  : undefined,
              latitude: dto.latitude,
              longitude: dto.longitude,
              providerPlaceId:
                dto.providerPlaceId !== undefined
                  ? clean(dto.providerPlaceId) ?? null
                  : undefined,
              buildingName:
                dto.buildingName !== undefined
                  ? clean(dto.buildingName) ?? null
                  : undefined,
              apartmentNumber:
                dto.apartmentNumber !== undefined
                  ? clean(dto.apartmentNumber) ?? null
                  : undefined,
              landmark:
                dto.landmark !== undefined
                  ? clean(dto.landmark) ?? null
                  : undefined,
              accessInstructions:
                dto.accessInstructions !== undefined
                  ? clean(dto.accessInstructions) ?? null
                  : undefined,
              normalizedAddressKey:
                normalizedAddressKey || null,
              isDefault: dto.isDefault,
            },
          });
        },
      );

    return {
      success: true,
      message: 'Saved place updated',
      data: location,
    };
  }

  async deleteServiceLocation(
    userId: string,
    locationId: string,
  ) {
    const location = await this.prisma.serviceLocation.findFirst({
      where: {
        id: locationId,
        ownerId: userId,
        active: true,
      },
      select: { id: true },
    });

    if (!location) {
      throw new NotFoundException('Saved place not found');
    }

    await this.prisma.serviceLocation.update({
      where: { id: locationId },
      data: {
        active: false,
        archivedAt: new Date(),
        isDefault: false,
      },
    });

    return {
      success: true,
      message: 'Place removed from your saved locations.',
    };
  }

  private async assertRecipientOwnership(
    userId: string,
    recipientId: string,
  ) {
    const recipient =
      await this.prisma.careRecipient.findUnique({
        where: {
          id: recipientId,
        },
        select: {
          id: true,
          clientId: true,
          deletedAt: true,
        },
      });

    if (
      !recipient ||
      recipient.deletedAt
    ) {
      throw new NotFoundException(
        'Care recipient not found',
      );
    }

    if (recipient.clientId !== userId) {
      throw new ForbiddenException(
        'You cannot access this care recipient',
      );
    }

    return recipient;
  }

  private async assertLocationOwnership(
    userId: string,
    locationId: string,
  ) {
    const location =
      await this.prisma.serviceLocation.findUnique({
        where: {
          id: locationId,
        },
        select: {
          id: true,
          ownerId: true,
        },
      });

    if (!location) {
      throw new NotFoundException(
        'Service location not found',
      );
    }

    if (location.ownerId !== userId) {
      throw new ForbiddenException(
        'You cannot access this service location',
      );
    }

    return location;
  }

  private async assertCompletedCareRelationship(
    clientId: string,
    caretakerId: string,
  ) {
    const completed = await this.prisma.booking.findFirst({
      where: {
        clientId,
        status: BookingStatus.COMPLETED,
        assignments: {
          some: {
            caretakerId,
          },
        },
      },
      select: {
        id: true,
      },
    });

    if (!completed) {
      throw new ForbiddenException({
        code: 'FAVOURITE_REQUIRES_COMPLETED_CARE',
        message:
          'You can favourite a caretaker after you have completed a care session with them.',
      });
    }
  }

  async listFavouriteCaretakers(
    clientId: string,
  ) {
    const favourites =
      await this.prisma.clientFavouriteCaretaker.findMany({
        where: {
          clientId,
        },
        orderBy: {
          createdAt: 'desc',
        },
        select: {
          createdAt: true,
          caretaker: {
            select: {
              id: true,
              publicCode: true,
              operationalStatus: true,
              rating: true,
              totalJobs: true,
              yearsOfExperience: true,
              professionalBio: true,
              user: {
                select: {
                  firstName: true,
                  profilePhoto: true,
                },
              },
              services: {
                where: {
                  active: true,
                },
                select: {
                  serviceType: true,
                },
              },
            },
          },
        },
      });

    return {
      success: true,
      data: favourites.map(item => ({
        caretakerId: item.caretaker.id,
        publicCode: item.caretaker.publicCode,
        firstName: item.caretaker.user.firstName,
        profilePhoto: item.caretaker.user.profilePhoto,
        rating: item.caretaker.rating,
        totalJobs: item.caretaker.totalJobs,
        yearsOfExperience:
          item.caretaker.yearsOfExperience,
        professionalBio:
          item.caretaker.professionalBio,
        verificationStatus:
          item.caretaker.operationalStatus ===
          CaretakerStatus.ACTIVE
            ? 'CARETAKE_APPROVED'
            : 'UNAVAILABLE',
        serviceTypes:
          item.caretaker.services.map(
            service => service.serviceType,
          ),
        favouritedAt: item.createdAt,
      })),
    };
  }

  async favouriteCaretaker(
    clientId: string,
    caretakerId: string,
  ) {
    await this.assertCompletedCareRelationship(
      clientId,
      caretakerId,
    );

    const caretaker =
      await this.prisma.caretakerProfile.findFirst({
        where: {
          id: caretakerId,
          user: {
            deletedAt: null,
          },
        },
        select: {
          id: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException({
        code: 'CARETAKER_NOT_FOUND',
        message:
          'We could not find this caretaker.',
      });
    }

    const favourite =
      await this.prisma.clientFavouriteCaretaker.upsert({
        where: {
          clientId_caretakerId: {
            clientId,
            caretakerId,
          },
        },
        create: {
          clientId,
          caretakerId,
        },
        update: {},
      });

    return {
      success: true,
      message: 'Caretaker added to favourites.',
      data: {
        caretakerId,
        favouritedAt: favourite.createdAt,
      },
    };
  }

  async removeFavouriteCaretaker(
    clientId: string,
    caretakerId: string,
  ) {
    await this.prisma.clientFavouriteCaretaker.deleteMany({
      where: {
        clientId,
        caretakerId,
      },
    });

    return {
      success: true,
      message: 'Caretaker removed from favourites.',
    };
  }

  async getCareAgain(
    clientId: string,
  ) {
    const [bookings, favourites] =
      await Promise.all([
        this.prisma.booking.findMany({
          where: {
            clientId,
            status: BookingStatus.COMPLETED,
            assignments: {
              some: {},
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 30,
          select: {
            id: true,
            serviceType: true,
            requestedDurationMinutes: true,
            createdAt: true,
            careRecipient: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
            serviceLocation: {
              select: {
                addressText: true,
                latitude: true,
                longitude: true,
              },
            },
            activities: {
              where: {
                removedAt: null,
              },
              orderBy: {
                sortOrder: 'asc',
              },
              select: {
                title: true,
              },
            },
            session: {
              select: {
                completedAt: true,
              },
            },
            assignments: {
              orderBy: {
                assignedAt: 'desc',
              },
              take: 1,
              select: {
                caretaker: {
                  select: {
                    id: true,
                    publicCode: true,
                    operationalStatus: true,
                    rating: true,
                    totalJobs: true,
                    yearsOfExperience: true,
                    user: {
                      select: {
                        firstName: true,
                        profilePhoto: true,
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        this.prisma.clientFavouriteCaretaker.findMany({
          where: {
            clientId,
          },
          select: {
            caretakerId: true,
          },
        }),
      ]);

    const favouriteIds = new Set(
      favourites.map(
        item => item.caretakerId,
      ),
    );

    const seenCaretakers =
      new Set<string>();

    const suggestions: Array<{
      sourceBookingId: string;
      serviceType: ServiceType;
      requestedDurationHours: number;
      completedAt: Date;
      careRecipient: {
        id: string;
        firstName: string;
        lastName: string | null;
      } | null;
      location: {
        addressText: string;
        latitude: number;
        longitude: number;
      } | null;
      activities: string[];
      caretaker: {
        id: string;
        publicCode: string;
        firstName: string;
        profilePhoto: string | null;
        rating: number;
        totalJobs: number;
        yearsOfExperience: number;
        verificationStatus:
          | 'CARETAKE_APPROVED'
          | 'UNAVAILABLE';
      };
      favourite: boolean;
    }> = [];

    for (const booking of bookings) {
      const caretaker =
        booking.assignments[0]
          ?.caretaker;

      if (
        !caretaker ||
        seenCaretakers.has(
          caretaker.id,
        )
      ) {
        continue;
      }

      seenCaretakers.add(
        caretaker.id,
      );

      suggestions.push({
        sourceBookingId:
          booking.id,
        serviceType:
          booking.serviceType,
        requestedDurationHours:
          booking.requestedDurationMinutes /
          60,
        completedAt:
          booking.session?.completedAt ??
          booking.createdAt,
        careRecipient:
          booking.careRecipient,
        location:
          booking.serviceLocation,
        activities:
          booking.activities.map(
            activity =>
              activity.title,
          ),
        caretaker: {
          id: caretaker.id,
          publicCode:
            caretaker.publicCode,
          firstName:
            caretaker.user.firstName,
          profilePhoto:
            caretaker.user
              .profilePhoto,
          rating:
            caretaker.rating,
          totalJobs:
            caretaker.totalJobs,
          yearsOfExperience:
            caretaker.yearsOfExperience,
          verificationStatus:
            caretaker.operationalStatus ===
            CaretakerStatus.ACTIVE
              ? 'CARETAKE_APPROVED'
              : 'UNAVAILABLE',
        },
        favourite:
          favouriteIds.has(
            caretaker.id,
          ),
      });
    }

    suggestions.sort((a, b) => {
      if (
        a.favourite !==
        b.favourite
      ) {
        return a.favourite
          ? -1
          : 1;
      }

      return (
        b.completedAt.getTime() -
        a.completedAt.getTime()
      );
    });

    return {
      success: true,
      data: suggestions.slice(0, 8),
    };
  }

}