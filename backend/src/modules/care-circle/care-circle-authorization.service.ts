import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CareCircleAuthorizationService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async hasRecipientAccess(
    userId: string,
    careRecipientId: string,
  ): Promise<boolean> {
    const recipient =
      await this.prisma.careRecipient.findFirst({
        where: {
          id: careRecipientId,
          deletedAt: null,
          OR: [
            { clientId: userId },
            {
              careCircleMemberships: {
                some: {
                  memberUserId: userId,
                  revokedAt: null,
                },
              },
            },
          ],
        },
        select: { id: true },
      });

    return Boolean(recipient);
  }

  async requireRecipientAccess(
    userId: string,
    careRecipientId: string,
  ): Promise<void> {
    const exists =
      await this.prisma.careRecipient.findFirst({
        where: {
          id: careRecipientId,
          deletedAt: null,
        },
        select: { id: true },
      });

    if (!exists) {
      throw new NotFoundException({
        code: 'CARE_RECIPIENT_NOT_FOUND',
        message: 'We could not find this care recipient.',
      });
    }

    const allowed =
      await this.hasRecipientAccess(
        userId,
        careRecipientId,
      );

    if (!allowed) {
      throw new ForbiddenException({
        code: 'CARE_RECIPIENT_ACCESS_DENIED',
        message:
          'You do not have access to this care recipient.',
      });
    }
  }

  async requireBookingAccess(
    userId: string,
    bookingId: string,
  ): Promise<void> {
    const booking =
      await this.prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
          clientId: true,
          careRecipientId: true,
        },
      });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'We could not find this booking.',
      });
    }

    if (booking.clientId === userId) {
      return;
    }

    if (!booking.careRecipientId) {
      throw new ForbiddenException({
        code: 'BOOKING_ACCESS_DENIED',
        message:
          'You do not have access to this booking.',
      });
    }

    await this.requireRecipientAccess(
      userId,
      booking.careRecipientId,
    );
  }

  async requireSessionAccess(
    userId: string,
    sessionId: string,
  ): Promise<void> {
    const session =
      await this.prisma.session.findUnique({
        where: { id: sessionId },
        select: {
          clientId: true,
          booking: {
            select: {
              careRecipientId: true,
            },
          },
        },
      });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'We could not find this care session.',
      });
    }

    if (session.clientId === userId) {
      return;
    }

    const recipientId =
      session.booking.careRecipientId;

    if (!recipientId) {
      throw new ForbiddenException({
        code: 'SESSION_ACCESS_DENIED',
        message:
          'You do not have access to this care session.',
      });
    }

    await this.requireRecipientAccess(
      userId,
      recipientId,
    );
  }

  recipientAccessWhere(userId: string) {
    return {
      OR: [
        { clientId: userId },
        {
          careCircleMemberships: {
            some: {
              memberUserId: userId,
              revokedAt: null,
            },
          },
        },
      ],
    };
  }

  bookingAccessWhere(userId: string) {
    return {
      OR: [
        { clientId: userId },
        {
          careRecipient: {
            is: {
              careCircleMemberships: {
                some: {
                  memberUserId: userId,
                  revokedAt: null,
                },
              },
            },
          },
        },
      ],
    };
  }
}
