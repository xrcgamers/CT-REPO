import {
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  ConfigService,
} from '@nestjs/config';

import {
  PrismaService,
} from '../../database/prisma.service';

interface ExpoPushTicket {
  status:
    | 'ok'
    | 'error';
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
}

@Injectable()
export class ExpoPushService {
  private readonly logger =
    new Logger(
      ExpoPushService.name,
    );

  constructor(
    private readonly prisma:
      PrismaService,
    private readonly config:
      ConfigService,
  ) {}

  async sendToUser(input: {
    userId: string;
    title: string;
    body: string;
    data?: Record<
      string,
      unknown
    >;
  }) {
    const user =
      await this.prisma.user.findUnique({
        where: {
          id:
            input.userId,
        },
        select: {
          pushNotifications:
            true,
          notificationsEnabled:
            true,
          devices: {
            where: {
              active:
                true,
              pushToken: {
                not: null,
              },
            },
            select: {
              id: true,
              pushToken: true,
            },
          },
        },
      });

    if (
      !user ||
      !user.notificationsEnabled ||
      !user.pushNotifications
    ) {
      return;
    }

    const devices =
      user.devices.filter(
        (
          device,
        ): device is {
          id: string;
          pushToken: string;
        } =>
          Boolean(
            device.pushToken,
          ),
      );

    if (
      devices.length === 0
    ) {
      return;
    }

    const accessToken =
      this.config.get<string>(
        'EXPO_ACCESS_TOKEN',
      );

    for (
      let index = 0;
      index <
      devices.length;
      index += 100
    ) {
      const batch =
        devices.slice(
          index,
          index + 100,
        );

      try {
        const response =
          await fetch(
            'https://exp.host/--/api/v2/push/send',
            {
              method:
                'POST',
              headers: {
                Accept:
                  'application/json',
                'Content-Type':
                  'application/json',
                ...(accessToken
                  ? {
                      Authorization:
                        `Bearer ${accessToken}`,
                    }
                  : {}),
              },
              body:
                JSON.stringify(
                  batch.map(
                    (
                      device,
                    ) => ({
                      to:
                        device.pushToken,
                      title:
                        input.title,
                      body:
                        input.body,
                      sound:
                        'default',
                      data:
                        input.data ??
                        {},
                    }),
                  ),
                ),
            },
          );

        const result =
          (await response.json()) as {
            data?:
              ExpoPushTicket[];
            errors?: unknown[];
          };

        if (
          !response.ok
        ) {
          this.logger.warn(
            `Expo push request failed with HTTP ${response.status}`,
          );

          continue;
        }

        const tickets =
          result.data ??
          [];

        for (
          let i = 0;
          i <
          tickets.length;
          i += 1
        ) {
          const ticket =
            tickets[i];

          if (
            ticket.status ===
              'error' &&
            ticket.details
              ?.error ===
              'DeviceNotRegistered'
          ) {
            await this.prisma.device.update({
              where: {
                id:
                  batch[i]
                    .id,
              },
              data: {
                active:
                  false,
              },
            });
          }
        }
      } catch (
        error
      ) {
        this.logger.warn(
          `Expo push delivery failed: ${
            error instanceof Error
              ? error.message
              : String(
                  error,
                )
          }`,
        );
      }
    }
  }
}
