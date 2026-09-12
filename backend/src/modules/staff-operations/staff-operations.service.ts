import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  CaretakerStatus,
  ComplaintStatus,
  IncidentSeverity,
  IncidentStatus,
  Prisma,
  Role,
} from '@prisma/client';

import { PrismaService } from '../../database/prisma.service';
import { SessionService } from '../session/session.service';
import { StaffSearchDto } from './dto/staff-search.dto';
import { SuspendCaretakerDto } from './dto/suspend-caretaker.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';
import { UpdateIncidentDto } from './dto/update-incident.dto';

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
};

@Injectable()
export class StaffOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
  ) {}

  async dashboard() {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const [
      clients,
      caretakers,
      matching,
      activeSessions,
      openComplaints,
      criticalIncidents,
      activeContracts,
      overdueCommission,
      todaysBookings,
    ] = await Promise.all([
      this.prisma.user.count({
        where: {
          role: Role.CLIENT,
          deletedAt: null,
        },
      }),
      this.prisma.caretakerProfile.count(),
      this.prisma.booking.count({
        where: {
          status: BookingStatus.MATCHING,
        },
      }),
      this.prisma.session.count({
        where: {
          status: {
            in: [
              'CT_EN_ROUTE',
              'CT_ARRIVED',
              'IN_PROGRESS',
              'COMPLETION_REQUESTED',
            ],
          },
        },
      }),
      this.prisma.complaint.count({
        where: {
          status: {
            in: [
              ComplaintStatus.OPEN,
              ComplaintStatus.UNDER_REVIEW,
              ComplaintStatus.AWAITING_CLIENT,
              ComplaintStatus.AWAITING_CARETAKER,
            ],
          },
        },
      }),
      this.prisma.incident.count({
        where: {
          severity: {
            in: [
              IncidentSeverity.HIGH,
              IncidentSeverity.CRITICAL,
            ],
          },
          status: {
            notIn: [
              IncidentStatus.RESOLVED,
              IncidentStatus.CLOSED,
            ],
          },
        },
      }),
      this.prisma.contract.count({
        where: {
          status: 'ACTIVE',
        },
      }),
      this.prisma.commissionObligation.count({
        where: {
          status: 'OVERDUE',
        },
      }),
      this.prisma.booking.count({
        where: {
          requestedStartAt: {
            gte: todayStart,
          },
        },
      }),
    ]);

    return {
      success: true,
      data: {
        clients,
        caretakers,
        matching,
        activeSessions,
        openComplaints,
        criticalIncidents,
        activeContracts,
        overdueCommission,
        todaysBookings,
      },
    };
  }

  async searchUsers(dto: StaffSearchDto) {
    const skip = (dto.page - 1) * dto.limit;
    const q = dto.q?.trim();

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(dto.role ? { role: dto.role } : {}),
      ...(q
        ? {
            OR: [
              { firstName: { contains: q, mode: 'insensitive' } },
              { lastName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
              {
                caretakerProfile: {
                  is: {
                    publicCode: {
                      contains: q,
                      mode: 'insensitive',
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: dto.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          emailVerified: true,
          phoneVerified: true,
          createdAt: true,
          clientProfile: true,
          caretakerProfile: {
            include: {
              services: true,
            },
          },
        },
      }),
    ]);

    return {
      success: true,
      data: rows,
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        pages: Math.ceil(total / dto.limit),
      },
    };
  }

  async getClient(userId: string) {
    const client = await this.prisma.user.findFirst({
      where: {
        id: userId,
        role: Role.CLIENT,
        deletedAt: null,
      },
      include: {
        clientProfile: true,
        locations: true,
        clientBookings: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: {
            session: true,
            assignments: {
              include: {
                caretaker: {
                  include: {
                    user: true,
                  },
                },
              },
            },
          },
        },
        clientContracts: {
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
        complaintsFiled: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        incidentsAsClient: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return { success: true, data: client };
  }

  async getCaretaker(caretakerId: string) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: { id: caretakerId },
        include: {
          user: true,
          services: true,
          languages: true,
          availabilityRules: true,
          availabilityExceptions: true,
          documents: {
            orderBy: { createdAt: 'desc' },
          },
          assignments: {
            orderBy: { createdAt: 'desc' },
            take: 25,
            include: {
              booking: true,
            },
          },
          sessions: {
            orderBy: { scheduledStartAt: 'desc' },
            take: 25,
          },
          primaryContracts: {
            orderBy: { createdAt: 'desc' },
            take: 20,
          },
          commissionObligations: {
            orderBy: { createdAt: 'desc' },
            take: 25,
          },
          complaints: {
            orderBy: { createdAt: 'desc' },
            take: 20,
          },
          incidents: {
            orderBy: { createdAt: 'desc' },
            take: 20,
          },
        },
      });

    if (!caretaker) {
      throw new NotFoundException('Caretaker not found');
    }

    return { success: true, data: caretaker };
  }

  async listBookings(dto: StaffSearchDto) {
    const skip = (dto.page - 1) * dto.limit;
    const q = dto.q?.trim();

    const where: Prisma.BookingWhereInput = {
      ...(dto.bookingStatus
        ? { status: dto.bookingStatus }
        : {}),
      ...(q
        ? {
            OR: [
              {
                publicCode: {
                  contains: q,
                  mode: 'insensitive',
                },
              },
              {
                client: {
                  is: {
                    OR: [
                      {
                        firstName: {
                          contains: q,
                          mode: 'insensitive',
                        },
                      },
                      {
                        lastName: {
                          contains: q,
                          mode: 'insensitive',
                        },
                      },
                      {
                        phone: {
                          contains: q,
                          mode: 'insensitive',
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        skip,
        take: dto.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          client: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
          serviceLocation: true,
          pricingSnapshot: true,
          assignments: {
            include: {
              caretaker: {
                include: {
                  user: {
                    select: {
                      firstName: true,
                      lastName: true,
                      phone: true,
                    },
                  },
                },
              },
            },
          },
          session: true,
          assignmentAttempts: {
            orderBy: {
              sequenceNumber: 'desc',
            },
            take: 10,
          },
        },
      }),
    ]);

    return {
      success: true,
      data: rows,
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        pages: Math.ceil(total / dto.limit),
      },
    };
  }

  async liveOperations() {
    const sessions = await this.prisma.session.findMany({
      where: {
        status: {
          in: [
            'CT_EN_ROUTE',
            'CT_ARRIVED',
            'IN_PROGRESS',
            'COMPLETION_REQUESTED',
            'COMPLETION_CONFIRMED',
          ],
        },
      },
      orderBy: {
        scheduledStartAt: 'asc',
      },
      include: {
        booking: {
          include: {
            serviceLocation: true,
            client: {
              select: {
                firstName: true,
                lastName: true,
                phone: true,
              },
            },
          },
        },
        caretaker: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                phone: true,
              },
            },
          },
        },
        activities: true,
        complaints: {
          where: {
            status: {
              in: ['OPEN', 'UNDER_REVIEW', 'AWAITING_CLIENT', 'AWAITING_CARETAKER'],
            },
          },
          select: { id: true, status: true, subject: true },
        },
      },
    });

    return { success: true, data: sessions };
  }

  async liveOperationDetail(sessionId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        booking: { select: { id: true, publicCode: true } },
        complaints: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            subject: true,
            description: true,
            resolution: true,
            createdAt: true,
            resolvedAt: true,
          },
        },
        incidents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            type: true,
            severity: true,
            description: true,
            resolution: true,
            createdAt: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'We could not find this live session.',
      });
    }

    return { success: true, data: session };
  }

  async matchingQueue() {
    const bookings = await this.prisma.booking.findMany({
      where: {
        status: {
          in: [
            BookingStatus.SUBMITTED,
            BookingStatus.MATCHING,
          ],
        },
      },
      orderBy: {
        requestedStartAt: 'asc',
      },
      include: {
        client: {
          select: {
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
        serviceLocation: true,
        assignmentAttempts: {
          orderBy: {
            sequenceNumber: 'desc',
          },
          include: {
            caretaker: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                    phone: true,
                  },
                },
              },
            },
            reservation: true,
          },
        },
      },
    });

    return { success: true, data: bookings };
  }

  async contractQueue() {
    const contracts = await this.prisma.contract.findMany({
      where: {
        status: {
          in: [
            'PENDING_CT_CONFIRMATION',
            'PENDING_CLIENT_ACCEPTANCE',
            'ACTIVE',
          ],
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        client: {
          select: {
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
        primaryCaretaker: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                phone: true,
              },
            },
          },
        },
        scheduleDays: true,
        sessions: {
          where: {
            status: {
              in: [
                'TIME_CHANGE_REQUESTED',
                'RELIEF_REQUESTED',
                'RELIEF_MATCHING',
                'SERVICE_FAILURE',
              ],
            },
          },
          orderBy: {
            serviceDate: 'asc',
          },
        },
        amendments: {
          where: {
            status: 'PENDING',
          },
        },
        compensations: {
          where: {
            status: 'REQUESTED',
          },
        },
      },
    });

    return { success: true, data: contracts };
  }

  async financeQueue() {
    const [
      disputes,
      overdueCommission,
      pendingTransactions,
    ] = await Promise.all([
      this.prisma.physicalPaymentRecord.findMany({
        where: {
          status: 'DISPUTED',
        },
        orderBy: {
          disputedAt: 'asc',
        },
        include: {
          client: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
          caretaker: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  phone: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.commissionObligation.findMany({
        where: {
          status: {
            in: [
              'OVERDUE',
              'DISPUTED',
            ],
          },
        },
        orderBy: {
          dueAt: 'asc',
        },
        include: {
          caretaker: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  phone: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.paymentTransaction.findMany({
        where: {
          status: {
            in: [
              'PENDING',
              'PENDING_VERIFICATION',
            ],
          },
        },
        orderBy: {
          createdAt: 'asc',
        },
      }),
    ]);

    return {
      success: true,
      data: {
        disputes,
        overdueCommission,
        pendingTransactions,
      },
    };
  }

  async listComplaints(dto: StaffSearchDto) {
    const skip = (dto.page - 1) * dto.limit;
    const where: Prisma.ComplaintWhereInput = {
      ...(dto.complaintStatus
        ? { status: dto.complaintStatus }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.complaint.count({ where }),
      this.prisma.complaint.findMany({
        where,
        skip,
        take: dto.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          complainant: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
            },
          },
          caretaker: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  phone: true,
                },
              },
            },
          },
          evidence: true,
          booking: true,
          session: true,
        },
      }),
    ]);

    return {
      success: true,
      data: rows,
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        pages: Math.ceil(total / dto.limit),
      },
    };
  }

  async updateComplaint(
    staffUserId: string,
    complaintId: string,
    dto: UpdateComplaintDto,
    metadata: RequestMetadata,
  ) {
    const current = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
    });

    if (!current) {
      throw new NotFoundException({
        code: 'COMPLAINT_NOT_FOUND',
        message: 'We could not find this reported problem.',
      });
    }

    const now = new Date();
    const nextStatus = dto.status ?? current.status;

    if (
      (nextStatus === ComplaintStatus.RESOLVED || nextStatus === ComplaintStatus.CLOSED) &&
      !(dto.resolution ?? current.resolution)?.trim()
    ) {
      throw new BadRequestException({
        code: 'COMPLAINT_RESOLUTION_REQUIRED',
        message: 'Enter a resolution before marking this reported problem as resolved.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.complaint.update({
        where: { id: complaintId },
        data: {
          status: dto.status,
          assignedStaffId: dto.assignedStaffId,
          resolution: dto.resolution,
          resolvedAt:
            nextStatus === ComplaintStatus.RESOLVED
              ? current.resolvedAt ?? now
              : nextStatus === ComplaintStatus.CLOSED
                ? current.resolvedAt ?? now
                : current.resolvedAt,
          closedAt:
            nextStatus === ComplaintStatus.CLOSED
              ? current.closedAt ?? now
              : current.closedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'COMPLAINT_UPDATED',
          entityType: 'Complaint',
          entityId: complaintId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            status: current.status,
            assignedStaffId: current.assignedStaffId,
            resolution: current.resolution,
          } as Prisma.InputJsonValue,
          afterValues: {
            status: row.status,
            assignedStaffId: row.assignedStaffId,
            resolution: row.resolution,
          } as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    if (
      (updated.status === ComplaintStatus.RESOLVED || updated.status === ComplaintStatus.CLOSED) &&
      updated.sessionId
    ) {
      await this.sessionService.resumeCompletionAfterProblemResolution(
        updated.sessionId,
      );
    }

    return { success: true, data: updated };
  }

  async listIncidents(dto: StaffSearchDto) {
    const skip = (dto.page - 1) * dto.limit;

    const where: Prisma.IncidentWhereInput = {
      ...(dto.incidentStatus
        ? { status: dto.incidentStatus }
        : {}),
      ...(dto.incidentSeverity
        ? { severity: dto.incidentSeverity }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.incident.count({ where }),
      this.prisma.incident.findMany({
        where,
        skip,
        take: dto.limit,
        orderBy: [
          { severity: 'desc' },
          { createdAt: 'desc' },
        ],
        include: {
          reporter: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
            },
          },
          client: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
          caretaker: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  phone: true,
                },
              },
            },
          },
          evidence: true,
          booking: true,
          session: true,
        },
      }),
    ]);

    return {
      success: true,
      data: rows,
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        pages: Math.ceil(total / dto.limit),
      },
    };
  }

  async updateIncident(
    staffUserId: string,
    incidentId: string,
    dto: UpdateIncidentDto,
    metadata: RequestMetadata,
  ) {
    const current = await this.prisma.incident.findUnique({
      where: { id: incidentId },
    });

    if (!current) {
      throw new NotFoundException('Incident not found');
    }

    if (
      dto.status === IncidentStatus.CLOSED &&
      !dto.resolution &&
      !current.resolution
    ) {
      throw new BadRequestException(
        'A resolution is required before closing an incident',
      );
    }

    const now = new Date();
    const nextStatus = dto.status ?? current.status;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.incident.update({
        where: { id: incidentId },
        data: {
          status: dto.status,
          severity: dto.severity,
          assignedStaffId: dto.assignedStaffId,
          resolution: dto.resolution,
          resolvedAt:
            nextStatus === IncidentStatus.RESOLVED
              ? current.resolvedAt ?? now
              : nextStatus === IncidentStatus.CLOSED
                ? current.resolvedAt ?? now
                : current.resolvedAt,
          closedAt:
            nextStatus === IncidentStatus.CLOSED
              ? current.closedAt ?? now
              : current.closedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'INCIDENT_UPDATED',
          entityType: 'Incident',
          entityId: incidentId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            status: current.status,
            severity: current.severity,
            assignedStaffId: current.assignedStaffId,
            resolution: current.resolution,
          } as Prisma.InputJsonValue,
          afterValues: {
            status: row.status,
            severity: row.severity,
            assignedStaffId: row.assignedStaffId,
            resolution: row.resolution,
          } as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    return { success: true, data: updated };
  }

  async suspendCaretaker(
    staffUserId: string,
    caretakerId: string,
    dto: SuspendCaretakerDto,
    metadata: RequestMetadata,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: { id: caretakerId },
      });

    if (!caretaker) {
      throw new NotFoundException('Caretaker not found');
    }

    if (
      caretaker.operationalStatus ===
      CaretakerStatus.BANNED
    ) {
      throw new BadRequestException(
        'Banned caretaker cannot be moved to temporary suspension',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.caretakerProfile.update({
        where: { id: caretakerId },
        data: {
          operationalStatus:
            CaretakerStatus.SUSPENDED_FROM_ASSIGNMENTS,
          internalNotes: dto.reason,
        },
      });

      await tx.caretakerService.updateMany({
        where: {
          caretakerId,
          active: true,
        },
        data: {
          active: false,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: staffUserId,
          action: 'CT_SUSPENDED_FROM_ASSIGNMENTS',
          entityType: 'CaretakerProfile',
          entityId: caretakerId,
          reason: dto.reason,
          ipAddress: metadata.ipAddress,
          userAgent: metadata.userAgent,
          beforeValues: {
            operationalStatus:
              caretaker.operationalStatus,
          } as Prisma.InputJsonValue,
          afterValues: {
            operationalStatus:
              row.operationalStatus,
          } as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    return { success: true, data: updated };
  }

  async auditLogs(dto: StaffSearchDto) {
    const skip = (dto.page - 1) * dto.limit;
    const q = dto.q?.trim();

    const where: Prisma.AuditLogWhereInput = q
      ? {
          OR: [
            {
              action: {
                contains: q,
                mode: 'insensitive',
              },
            },
            {
              entityType: {
                contains: q,
                mode: 'insensitive',
              },
            },
            {
              entityId: {
                contains: q,
                mode: 'insensitive',
              },
            },
          ],
        }
      : {};

    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: dto.limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      success: true,
      data: rows,
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        pages: Math.ceil(total / dto.limit),
      },
    };
  }
  async getBookingDetail(bookingId: string) {
  const booking = await this.prisma.booking.findUnique({
    where: {
      id: bookingId,
    },
    include: {
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
        },
      },
      serviceLocation: true,
      pricingSnapshot: true,
      assignmentAttempts: {
        orderBy: {
          sequenceNumber: 'asc',
        },
        include: {
          caretaker: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  phone: true,
                },
              },
            },
          },
          reservation: true,
        },
      },
      assignments: {
        orderBy: {
          assignedAt: 'desc',
        },
        include: {
          caretaker: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                  phone: true,
                },
              },
            },
          },
        },
      },
      session: true,
    },
  });

  if (!booking) {
    throw new NotFoundException(
      'Booking not found',
    );
  }

  return {
    success: true,
    data: booking,
  };
}

async getLiveSessionDetail(sessionId: string) {
  const session = await this.prisma.session.findUnique({
    where: {
      id: sessionId,
    },
    include: {
      booking: {
        include: {
          serviceLocation: true,
        },
      },
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      },
      caretaker: {
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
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
          createdAt: 'desc',
        },
        take: 100,
      },
      extensions: {
        orderBy: {
          createdAt: 'desc',
        },
      },
    },
  });

  if (!session) {
    throw new NotFoundException(
      'Session not found',
    );
  }

  return {
    success: true,
    data: session,
  };
}

async getComplaintDetail(complaintId: string) {
  const complaint = await this.prisma.complaint.findUnique({
    where: {
      id: complaintId,
    },
    include: {
      complainant: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
        },
      },
      caretaker: {
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
        },
      },
      evidence: true,
      booking: true,
      session: true,
    },
  });

  if (!complaint) {
    throw new NotFoundException(
      'Complaint not found',
    );
  }

  return {
    success: true,
    data: complaint,
  };
}

async getIncidentDetail(incidentId: string) {
  const incident = await this.prisma.incident.findUnique({
    where: {
      id: incidentId,
    },
    include: {
      reporter: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
        },
      },
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      },
      caretaker: {
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
        },
      },
      evidence: true,
      booking: true,
      session: true,
    },
  });

  if (!incident) {
    throw new NotFoundException(
      'Incident not found',
    );
  }

  return {
    success: true,
    data: incident,
  };
}
}
