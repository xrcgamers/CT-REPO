import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { AssignmentStatus } from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { CareCircleAuthorizationService } from './care-circle-authorization.service';

@Injectable()
export class CareCircleQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: CareCircleAuthorizationService,
  ) {}

  async listAccessibleBookings(
    userId: string,
  ) {
    const bookings =
      await this.prisma.booking.findMany({
        where:
          this.authorization.bookingAccessWhere(
            userId,
          ),
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          careRecipient: true,
          serviceLocation: true,
          pricingSnapshot: true,
          assignments: {
            where: {
              status: AssignmentStatus.ACTIVE,
            },
            orderBy: {
              assignedAt: 'desc',
            },
            take: 1,
            include: {
              caretaker: {
                include: {
                  user: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                      profilePhoto: true,
                    },
                  },
                },
              },
            },
          },
          session: {
            select: {
              id: true,
              status: true,
              scheduledStartAt: true,
              scheduledEndAt: true,
              enRouteAt: true,
              arrivedAt: true,
              startedAt: true,
              completedAt: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          activities: {
            where: {
              removedAt: null,
            },
            orderBy: {
              sortOrder: 'asc',
            },
          },
        },
      });

    return {
      success: true,
      data: bookings,
    };
  }

  async getAccessibleBooking(
    userId: string,
    bookingId: string,
  ) {
    await this.authorization
      .requireBookingAccess(
        userId,
        bookingId,
      );

    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id: bookingId,
        },
        include: {
          careRecipient: true,
          serviceLocation: true,
          pricingSnapshot: true,
          assignments: {
            orderBy: {
              assignedAt: 'desc',
            },
            include: {
              caretaker: {
                include: {
                  user: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                      profilePhoto: true,
                    },
                  },
                },
              },
            },
          },
          session: {
            include: {
              activities: {
                orderBy: {
                  createdAt: 'asc',
                },
              },
              events: {
                orderBy: {
                  occurredAt: 'asc',
                },
              },
            },
          },
          activities: {
            where: {
              removedAt: null,
            },
            orderBy: {
              sortOrder: 'asc',
            },
          },
        },
      });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message:
          'We could not find this booking.',
      });
    }

    return {
      success: true,
      data: booking,
    };
  }

  async getAccessibleSession(
    userId: string,
    sessionId: string,
  ) {
    await this.authorization
      .requireSessionAccess(
        userId,
        sessionId,
      );

    const session =
      await this.prisma.session.findUnique({
        where: {
          id: sessionId,
        },
        include: {
          booking: {
            include: {
              careRecipient: true,
              serviceLocation: true,
              assignments: {
                where: {
                  status:
                    AssignmentStatus.ACTIVE,
                },
                orderBy: {
                  assignedAt: 'desc',
                },
                take: 1,
                include: {
                  caretaker: {
                    include: {
                      user: {
                        select: {
                          id: true,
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
          },
          activities: {
            orderBy: {
              createdAt: 'asc',
            },
          },
          events: {
            orderBy: {
              occurredAt: 'asc',
            },
          },
        },
      });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message:
          'We could not find this care session.',
      });
    }

    return {
      success: true,
      data: session,
    };
  }
}
