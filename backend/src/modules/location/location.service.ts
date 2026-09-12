import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AvailabilityStatus,
  LocationPrecision,
  LocationPurpose,
  Role,
  TransportMode,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';

import { UpdateCaretakerLocationDto } from './dto/update-caretaker-location.dto';
import { UpdateCaretakerTransportModesDto } from './dto/update-caretaker-transport-modes.dto';

@Injectable()
export class LocationService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async updateCaretakerOperationalLocation(
    userId: string,
    dto: UpdateCaretakerLocationDto,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        include: {
          user: {
            select: {
              id: true,
              role: true,
            },
          },
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    if (
      caretaker.user.role !==
      Role.CARETAKER
    ) {
      throw new BadRequestException(
        'Only caretaker accounts can update operational location',
      );
    }

    if (
      caretaker.availabilityStatus ===
      AvailabilityStatus.OFFLINE
    ) {
      throw new BadRequestException(
        'Set availability before publishing operational location',
      );
    }

    const receivedAt =
      new Date();

    const capturedAt =
      dto.capturedAt
        ? new Date(dto.capturedAt)
        : receivedAt;

    if (
      Number.isNaN(
        capturedAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid capturedAt',
      );
    }

    const maximumFutureMs =
      5 * 60 * 1000;

    if (
      capturedAt.getTime() >
      receivedAt.getTime() + maximumFutureMs
    ) {
      throw new BadRequestException(
        'Location timestamp is invalid',
      );
    }

    if (
      dto.accuracyMeters !== undefined &&
      dto.accuracyMeters > 1000
    ) {
      throw new BadRequestException(
        'Location accuracy is too low',
      );
    }

    const result =
      await this.prisma.$transaction(
        async (tx) => {
          const event =
            await tx.locationEvent.create({
              data: {
                userId,
                latitude:
                  dto.latitude,
                longitude:
                  dto.longitude,
                accuracyMeters:
                  dto.accuracyMeters,
                purpose:
                  LocationPurpose.CT_DISCOVERY,
                precision:
                  LocationPrecision.EXACT,
                capturedAt,
              },
            });

          /*
           * currentLocationAt is the matching-freshness heartbeat:
           * it records when CareTake successfully receives a valid
           * operational location update from an AVAILABLE Caretaker.
           *
           * LocationEvent.capturedAt remains the device/GPS sample
           * timestamp for audit and history. A stationary Caretaker
           * may legitimately send the same cached GPS sample while
           * the server heartbeat continues to advance.
           */
          await tx.caretakerProfile.update({
            where: {
              id:
                caretaker.id,
            },
            data: {
              currentLatitude:
                dto.latitude,
              currentLongitude:
                dto.longitude,
              currentLocationAccuracy:
                dto.accuracyMeters,
              currentLocationAt:
                receivedAt,
            },
          });

          return event;
        },
      );

    return {
      success: true,
      message:
        'Caretaker operational location updated',
      data: {
        locationEventId:
          result.id,
        latitude:
          dto.latitude,
        longitude:
          dto.longitude,
        accuracyMeters:
          dto.accuracyMeters,
        capturedAt,
        currentLocationAt:
          receivedAt,
      },
    };
  }

  async getMyCurrentOperationalLocation(
    userId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          currentLatitude:
            true,
          currentLongitude:
            true,
          currentLocationAccuracy:
            true,
          currentLocationAt:
            true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return {
      success: true,
      data: caretaker,
    };
  }

  async getCaretakerTransportModes(
    userId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          id: true,
          transportModes: {
            where: {
              active: true,
            },
            select: {
              mode: true,
            },
            orderBy: {
              createdAt: 'asc',
            },
          },
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return {
      success: true,
      data: {
        modes: caretaker.transportModes.map(
          (entry) => entry.mode,
        ),
      },
    };
  }

  async updateCaretakerTransportModes(
    userId: string,
    dto: UpdateCaretakerTransportModesDto,
  ) {
    const modes = Array.from(
      new Set(dto.modes),
    ) as TransportMode[];

    if (modes.length === 0) {
      throw new BadRequestException(
        'Select at least one transport mode',
      );
    }

    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          id: true,
          user: {
            select: {
              role: true,
            },
          },
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    if (
      caretaker.user.role !==
      Role.CARETAKER
    ) {
      throw new BadRequestException(
        'Only caretaker accounts can update transport modes',
      );
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.caretakerTransportMode.updateMany({
          where: {
            caretakerId:
              caretaker.id,
            active: true,
            mode: {
              notIn: modes,
            },
          },
          data: {
            active: false,
          },
        });

        for (const mode of modes) {
          await tx.caretakerTransportMode.upsert({
            where: {
              caretakerId_mode: {
                caretakerId:
                  caretaker.id,
                mode,
              },
            },
            create: {
              caretakerId:
                caretaker.id,
              mode,
              active: true,
            },
            update: {
              active: true,
            },
          });
        }
      },
    );

    const activeModes =
      await this.prisma.caretakerTransportMode.findMany({
        where: {
          caretakerId:
            caretaker.id,
          active: true,
        },
        select: {
          mode: true,
        },
        orderBy: {
          createdAt: 'asc',
        },
      });

    return {
      success: true,
      message:
        'Caretaker transport modes updated',
      data: {
        modes: activeModes.map(
          (entry) => entry.mode,
        ),
      },
    };
  }
}
