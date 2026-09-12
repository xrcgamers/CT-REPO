import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AvailabilityStatus,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CaretakerAvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async getMyAvailability(userId: string) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          availabilityStatus: true,
          currentLocationAt: true,
          currentLocationAccuracy: true,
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
        availabilityStatus:
          caretaker.availabilityStatus,
        available:
          caretaker.availabilityStatus ===
          AvailabilityStatus.AVAILABLE,
        currentLocationAt:
          caretaker.currentLocationAt,
        currentLocationAccuracy:
          caretaker.currentLocationAccuracy,
      },
    };
  }

  async setMyAvailability(
    userId: string,
    available: boolean,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          availabilityStatus: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    const availabilityStatus =
      available
        ? AvailabilityStatus.AVAILABLE
        : AvailabilityStatus.OFFLINE;

    const updated =
      await this.prisma.caretakerProfile.update({
        where: {
          id: caretaker.id,
        },
        data: {
          availabilityStatus,
        },
        select: {
          availabilityStatus: true,
          currentLocationAt: true,
          currentLocationAccuracy: true,
        },
      });

    return {
      success: true,
      message: available
        ? 'You are available for new care requests.'
        : 'You are unavailable for new care requests. Your current care session is not affected.',
      data: {
        availabilityStatus:
          updated.availabilityStatus,
        available:
          updated.availabilityStatus ===
          AvailabilityStatus.AVAILABLE,
        currentLocationAt:
          updated.currentLocationAt,
        currentLocationAccuracy:
          updated.currentLocationAccuracy,
      },
    };
  }
}
