import {
  Injectable,
} from '@nestjs/common';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  RegisterDeviceDto,
} from './dto/register-device.dto';

@Injectable()
export class DeviceService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async register(
    userId: string,
    dto: RegisterDeviceDto,
  ) {
    const device =
      await this.prisma.device.upsert({
        where: {
          userId_deviceId: {
            userId,
            deviceId:
              dto.deviceId,
          },
        },
        create: {
          userId,
          deviceId:
            dto.deviceId,
          platform:
            dto.platform,
          pushToken:
            dto.pushToken,
          appVersion:
            dto.appVersion,
          osVersion:
            dto.osVersion,
          deviceModel:
            dto.deviceModel,
          active:
            true,
          lastActiveAt:
            new Date(),
        },
        update: {
          platform:
            dto.platform,
          pushToken:
            dto.pushToken,
          appVersion:
            dto.appVersion,
          osVersion:
            dto.osVersion,
          deviceModel:
            dto.deviceModel,
          active:
            true,
          lastActiveAt:
            new Date(),
        },
      });

    return {
      success: true,
      data:
        device,
    };
  }

  async deactivate(
    userId: string,
    deviceId:
      string,
  ) {
    await this.prisma.device.updateMany({
      where: {
        userId,
        deviceId,
      },
      data: {
        active:
          false,
      },
    });

    return {
      success: true,
    };
  }
}
