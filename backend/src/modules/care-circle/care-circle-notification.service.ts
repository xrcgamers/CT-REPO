import {
  Injectable,
} from '@nestjs/common';

import {
  NotificationChannel,
  NotificationType,
  Prisma,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';

type RecipientNotificationInput = {
  careRecipientId: string;
  title: string;
  body: string;
  type?: NotificationType;
  referenceType?: string;
  referenceId?: string;
  actionRequired?: boolean;
  data?: Prisma.InputJsonValue;
  excludeUserIds?: string[];
};

@Injectable()
export class CareCircleNotificationService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async recipientAudienceUserIds(
    careRecipientId: string,
  ): Promise<string[]> {
    const recipient =
      await this.prisma
        .careRecipient.findUnique({
          where: {
            id: careRecipientId,
          },
          select: {
            clientId: true,
            careCircleMemberships: {
              where: {
                revokedAt: null,
              },
              select: {
                memberUserId: true,
              },
            },
          },
        });

    if (!recipient) {
      return [];
    }

    return [
      ...new Set([
        recipient.clientId,
        ...recipient
          .careCircleMemberships
          .map(
            membership =>
              membership.memberUserId,
          ),
      ]),
    ];
  }

  async notifyRecipient(
    input: RecipientNotificationInput,
  ) {
    const audience =
      await this.recipientAudienceUserIds(
        input.careRecipientId,
      );

    const excluded =
      new Set(
        input.excludeUserIds ?? [],
      );

    const userIds =
      audience.filter(
        userId =>
          !excluded.has(userId),
      );

    if (userIds.length === 0) {
      return {
        count: 0,
      };
    }

    return this.prisma
      .notification.createMany({
        data: userIds.map(
          userId => ({
            userId,
            type:
              input.type ??
              NotificationType.SYSTEM,
            channel:
              NotificationChannel.IN_APP,
            title: input.title,
            body: input.body,
            data:
              input.data ?? undefined,
            referenceType:
              input.referenceType,
            referenceId:
              input.referenceId,
            actionRequired:
              input.actionRequired ??
              false,
          }),
        ),
      });
  }

  async notifyBooking(
    bookingId: string,
    input: Omit<
      RecipientNotificationInput,
      'careRecipientId'
    >,
  ) {
    const booking =
      await this.prisma.booking
        .findUnique({
          where: {
            id: bookingId,
          },
          select: {
            careRecipientId: true,
            clientId: true,
          },
        });

    if (!booking) {
      return {
        count: 0,
      };
    }

    if (!booking.careRecipientId) {
      const excluded =
        new Set(
          input.excludeUserIds ?? [],
        );

      if (
        excluded.has(
          booking.clientId,
        )
      ) {
        return {
          count: 0,
        };
      }

      return this.prisma
        .notification.create({
          data: {
            userId:
              booking.clientId,
            type:
              input.type ??
              NotificationType.SYSTEM,
            channel:
              NotificationChannel.IN_APP,
            title: input.title,
            body: input.body,
            data:
              input.data ?? undefined,
            referenceType:
              input.referenceType,
            referenceId:
              input.referenceId,
            actionRequired:
              input.actionRequired ??
              false,
          },
        });
    }

    return this.notifyRecipient({
      ...input,
      careRecipientId:
        booking.careRecipientId,
    });
  }
}
