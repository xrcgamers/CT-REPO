import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationChannel,
  NotificationType,
  Prisma,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  ExpoPushService,
} from './expo-push.service';

@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma:
      PrismaService,
    private readonly expoPush:
      ExpoPushService,
  ) {}

  async create(input: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    data?:
      Prisma.InputJsonValue;
    referenceType?:
      string;
    referenceId?:
      string;
    actionRequired?:
      boolean;
    sendPush?:
      boolean;
  }) {
    const notification =
      await this.prisma.notification.create({
        data: {
          userId:
            input.userId,
          type:
            input.type,
          channel:
            NotificationChannel.IN_APP,
          title:
            input.title,
          body:
            input.body,
          data:
            input.data,
          referenceType:
            input.referenceType,
          referenceId:
            input.referenceId,
          actionRequired:
            input.actionRequired ??
            false,
          deliveredAt:
            new Date(),
        },
      });

    if (
      input.sendPush !==
      false
    ) {
      void this.expoPush.sendToUser({
        userId:
          input.userId,
        title:
          input.title,
        body:
          input.body,
        data: {
          notificationId:
            notification.id,
          type:
            input.type,
          referenceType:
            input.referenceType ??
            null,
          referenceId:
            input.referenceId ??
            null,
        },
      });
    }

    return notification;
  }

  async listForUser(
    userId: string,
  ) {
    const rows =
      await this.prisma.notification.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt:
            'desc',
        },
        take: 100,
      });

    const unread =
      await this.prisma.notification.count({
        where: {
          userId,
          readAt: null,
        },
      });

    return {
      success: true,
      data: {
        unread,
        notifications:
          rows,
      },
    };
  }

  async markRead(
    userId: string,
    notificationId:
      string,
  ) {
    const row =
      await this.prisma.notification.findFirst({
        where: {
          id:
            notificationId,
          userId,
        },
      });

    if (!row) {
      throw new NotFoundException(
        'Notification not found',
      );
    }

    const updated =
      await this.prisma.notification.update({
        where: {
          id:
            row.id,
        },
        data: {
          readAt:
            row.readAt ??
            new Date(),
        },
      });

    return {
      success: true,
      data:
        updated,
    };
  }

  async markAllRead(
    userId: string,
  ) {
    const now =
      new Date();

    const result =
      await this.prisma.notification.updateMany({
        where: {
          userId,
          readAt: null,
        },
        data: {
          readAt:
            now,
        },
      });

    return {
      success: true,
      data: {
        markedRead:
          result.count,
      },
    };
  }
}
