import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  ComplaintStatus,
  IncidentSeverity,
  IncidentStatus,
  Role,
  SessionStatus,
} from '@prisma/client';
import {
  randomBytes,
} from 'crypto';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  CreateComplaintDto,
} from './dto/create-complaint.dto';
import {
  CreateFeedbackDto,
} from './dto/create-feedback.dto';
import {
  CreateIncidentDto,
} from './dto/create-incident.dto';
import {
  RespondToComplaintDto,
} from './dto/respond-to-complaint.dto';
import {
  UpdateFeedbackDto,
} from './dto/update-feedback.dto';

const FEEDBACK_EDIT_HOURS =
  48;

@Injectable()
export class FeedbackSafetyService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async createFeedback(
    userId: string,
    role: Role,
    sessionId: string,
    dto: CreateFeedbackDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can leave session feedback',
      );
    }

    const session =
      await this.prisma.session.findUnique({
        where: {
          id: sessionId,
        },
        select: {
          id: true,
          clientId: true,
          caretakerId: true,
          status: true,
        },
      });

    if (!session) {
      throw new NotFoundException(
        'Session not found',
      );
    }

    if (
      session.clientId !==
      userId
    ) {
      throw new ForbiddenException(
        'This session does not belong to you',
      );
    }

    if (
      session.status !==
        SessionStatus.COMPLETED &&
      session.status !==
        SessionStatus.COMPLETED_AUTO
    ) {
      throw new BadRequestException(
        'Feedback can only be submitted for a completed session',
      );
    }

    const existing =
      await this.prisma.feedback.findUnique({
        where: {
          sessionId,
        },
        select: {
          id: true,
        },
      });

    if (existing) {
      throw new BadRequestException(
        'Feedback already exists for this session',
      );
    }

    const now =
      new Date();

    const editableUntil =
      new Date(
        now.getTime() +
          FEEDBACK_EDIT_HOURS *
            60 *
            60 *
            1000,
      );

    const feedback =
      await this.prisma.$transaction(
        async (tx) => {
          const created =
            await tx.feedback.create({
              data: {
                sessionId:
                  session.id,
                clientId:
                  userId,
                caretakerId:
                  session.caretakerId,
                rating:
                  dto.rating,
                comment:
                  dto.comment?.trim(),
                submittedAt:
                  now,
                editableUntil,
              },
            });

          await this.recalculateCaretakerRating(
            tx,
            session.caretakerId,
          );

          return created;
        },
      );

    return {
      success: true,
      message:
        'Feedback submitted',
      data: feedback,
    };
  }

  async updateFeedback(
    userId: string,
    role: Role,
    feedbackId: string,
    dto: UpdateFeedbackDto,
  ) {
    if (
      role !== Role.CLIENT
    ) {
      throw new ForbiddenException(
        'Only the client can edit feedback',
      );
    }

    if (
      dto.rating === undefined &&
      dto.comment === undefined
    ) {
      throw new BadRequestException(
        'No feedback changes were provided',
      );
    }

    const feedback =
      await this.prisma.feedback.findUnique({
        where: {
          id:
            feedbackId,
        },
      });

    if (!feedback) {
      throw new NotFoundException(
        'Feedback not found',
      );
    }

    if (
      feedback.clientId !==
      userId
    ) {
      throw new ForbiddenException(
        'This feedback does not belong to you',
      );
    }

    if (
      feedback.editableUntil.getTime() <
      Date.now()
    ) {
      throw new BadRequestException(
        'The 48-hour feedback edit window has closed',
      );
    }

    const updated =
      await this.prisma.$transaction(
        async (tx) => {
          const row =
            await tx.feedback.update({
              where: {
                id:
                  feedback.id,
              },
              data: {
                rating:
                  dto.rating,
                comment:
                  dto.comment !== undefined
                    ? dto.comment.trim()
                    : undefined,
              },
            });

          await this.recalculateCaretakerRating(
            tx,
            feedback.caretakerId,
          );

          return row;
        },
      );

    return {
      success: true,
      message:
        'Feedback updated',
      data: updated,
    };
  }

  async listMyFeedback(
    userId: string,
    role: Role,
  ) {
    if (
      role === Role.CLIENT
    ) {
      const rows =
        await this.prisma.feedback.findMany({
          where: {
            clientId:
              userId,
          },
          include: {
            session: {
              select: {
                id: true,
                publicCode: true,
                completedAt: true,
              },
            },
            caretaker: {
              select: {
                id: true,
                publicCode: true,
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                    profilePhoto: true,
                  },
                },
              },
            },
          },
          orderBy: {
            submittedAt: 'desc',
          },
        });

      return {
        success: true,
        data: rows,
      };
    }

    if (
      role === Role.CARETAKER
    ) {
      const caretaker =
        await this.getCaretaker(
          userId,
        );

      const rows =
        await this.prisma.feedback.findMany({
          where: {
            caretakerId:
              caretaker.id,
          },
          include: {
            session: {
              select: {
                id: true,
                publicCode: true,
                completedAt: true,
              },
            },
          },
          orderBy: {
            submittedAt: 'desc',
          },
        });

      return {
        success: true,
        data: rows,
      };
    }

    throw new ForbiddenException();
  }

  async createComplaint(
    userId: string,
    role: Role,
    dto: CreateComplaintDto,
  ) {
    if (
      !dto.sessionId &&
      !dto.bookingId
    ) {
      throw new BadRequestException(
        'A complaint must reference a session or booking',
      );
    }

    const context =
      await this.resolveOperationalContext(
        userId,
        role,
        dto.sessionId,
        dto.bookingId,
      );

    const complaint =
      await this.prisma.complaint.create({
        data: {
          publicCode:
            this.generateCode(
              'CP',
            ),
          sessionId:
            context.sessionId,
          bookingId:
            context.bookingId,
          complainantId:
            userId,
          caretakerId:
            context.caretakerId,
          subject:
            dto.subject.trim(),
          description:
            dto.description.trim(),
          status:
            ComplaintStatus.OPEN,
        },
      });

    return {
      success: true,
      message:
        'Complaint submitted for Caretake review',
      data: complaint,
    };
  }

  async listMyComplaints(
    userId: string,
    role: Role,
  ) {
    const caretaker =
      role === Role.CARETAKER
        ? await this.getCaretaker(
            userId,
          )
        : null;

    const rows =
      await this.prisma.complaint.findMany({
        where:
          role === Role.CLIENT
            ? {
                complainantId:
                  userId,
              }
            : {
                OR: [
                  {
                    complainantId:
                      userId,
                  },
                  {
                    caretakerId:
                      caretaker!.id,
                  },
                ],
              },
        orderBy: {
          createdAt: 'desc',
        },
      });

    return {
      success: true,
      data: rows,
    };
  }

  async respondToComplaint(
    userId: string,
    role: Role,
    complaintId: string,
    dto: RespondToComplaintDto,
  ) {
    if (
      role !==
      Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Only the caretaker can submit the caretaker response',
      );
    }

    const caretaker =
      await this.getCaretaker(
        userId,
      );

    const complaint =
      await this.prisma.complaint.findUnique({
        where: {
          id:
            complaintId,
        },
      });

    if (!complaint) {
      throw new NotFoundException(
        'Complaint not found',
      );
    }

    if (
      complaint.caretakerId !==
      caretaker.id
    ) {
      throw new ForbiddenException(
        'This complaint does not involve you',
      );
    }

    if (
      complaint.status ===
        ComplaintStatus.RESOLVED ||
      complaint.status ===
        ComplaintStatus.CLOSED
    ) {
      throw new BadRequestException(
        'This complaint is already resolved or closed',
      );
    }

    const updated =
      await this.prisma.complaint.update({
        where: {
          id:
            complaint.id,
        },
        data: {
          caretakerResponse:
            dto.response.trim(),
          caretakerRespondedAt:
            new Date(),
          status:
            ComplaintStatus.UNDER_REVIEW,
        },
      });

    return {
      success: true,
      message:
        'Complaint response submitted',
      data: updated,
    };
  }

  async createIncident(
    userId: string,
    role: Role,
    dto: CreateIncidentDto,
  ) {
    if (
      !dto.sessionId &&
      !dto.bookingId
    ) {
      throw new BadRequestException(
        'An incident must reference a session or booking',
      );
    }

    const context =
      await this.resolveOperationalContext(
        userId,
        role,
        dto.sessionId,
        dto.bookingId,
      );

    const severity =
      dto.severity ??
      IncidentSeverity.MODERATE;

    const incident =
      await this.prisma.incident.create({
        data: {
          publicCode:
            this.generateCode(
              'IN',
            ),
          sessionId:
            context.sessionId,
          bookingId:
            context.bookingId,
          reporterId:
            userId,
          caretakerId:
            context.caretakerId,
          clientId:
            context.clientId,
          type:
            dto.type,
          severity,
          description:
            dto.description.trim(),
          immediateActionTaken:
            dto.immediateActionTaken?.trim(),
          status:
            severity ===
              IncidentSeverity.HIGH ||
            severity ===
              IncidentSeverity.CRITICAL
              ? IncidentStatus.ACTION_REQUIRED
              : IncidentStatus.OPEN,
        },
      });

    return {
      success: true,
      message:
        severity ===
          IncidentSeverity.HIGH ||
        severity ===
          IncidentSeverity.CRITICAL
          ? 'Urgent incident submitted for staff attention'
          : 'Incident submitted',
      data: incident,
    };
  }

  async listMyIncidents(
    userId: string,
    role: Role,
  ) {
    const caretaker =
      role === Role.CARETAKER
        ? await this.getCaretaker(
            userId,
          )
        : null;

    const rows =
      await this.prisma.incident.findMany({
        where:
          role === Role.CLIENT
            ? {
                OR: [
                  {
                    reporterId:
                      userId,
                  },
                  {
                    clientId:
                      userId,
                  },
                ],
              }
            : {
                OR: [
                  {
                    reporterId:
                      userId,
                  },
                  {
                    caretakerId:
                      caretaker!.id,
                  },
                ],
              },
        orderBy: [
          {
            createdAt: 'desc',
          },
        ],
      });

    return {
      success: true,
      data: rows,
    };
  }

  private async resolveOperationalContext(
    userId: string,
    role: Role,
    sessionId?: string,
    bookingId?: string,
  ) {
    if (
      role !== Role.CLIENT &&
      role !== Role.CARETAKER
    ) {
      throw new ForbiddenException(
        'Unsupported user role',
      );
    }

    const caretaker =
      role === Role.CARETAKER
        ? await this.getCaretaker(
            userId,
          )
        : null;

    if (sessionId) {
      const session =
        await this.prisma.session.findUnique({
          where: {
            id:
              sessionId,
          },
          select: {
            id: true,
            bookingId: true,
            clientId: true,
            caretakerId: true,
          },
        });

      if (!session) {
        throw new NotFoundException(
          'Session not found',
        );
      }

      const allowed =
        role === Role.CLIENT
          ? session.clientId ===
            userId
          : session.caretakerId ===
            caretaker!.id;

      if (!allowed) {
        throw new ForbiddenException(
          'You are not a participant in this session',
        );
      }

      if (
        bookingId &&
        bookingId !==
          session.bookingId
      ) {
        throw new BadRequestException(
          'The supplied booking does not match the session',
        );
      }

      return {
        sessionId:
          session.id,
        bookingId:
          session.bookingId,
        clientId:
          session.clientId,
        caretakerId:
          session.caretakerId,
      };
    }

    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id:
            bookingId!,
        },
        include: {
          assignments: {
            where: {
              status: {
                in: [
                  AssignmentStatus.ACTIVE,
                  AssignmentStatus.COMPLETED,
                ],
              },
            },
            orderBy: {
              assignedAt:
                'desc',
            },
            take: 1,
          },
        },
      });

    if (!booking) {
      throw new NotFoundException(
        'Booking not found',
      );
    }

    const assignedCaretakerId =
      booking.assignments[0]
        ?.caretakerId ??
      null;

    const allowed =
      role === Role.CLIENT
        ? booking.clientId ===
          userId
        : assignedCaretakerId ===
          caretaker!.id;

    if (!allowed) {
      throw new ForbiddenException(
        'You are not a participant in this booking',
      );
    }

    return {
      sessionId: null,
      bookingId:
        booking.id,
      clientId:
        booking.clientId,
      caretakerId:
        assignedCaretakerId,
    };
  }

  private async getCaretaker(
    userId: string,
  ) {
    const caretaker =
      await this.prisma.caretakerProfile.findUnique({
        where: {
          userId,
        },
        select: {
          id: true,
          publicCode: true,
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return caretaker;
  }

  private async recalculateCaretakerRating(
    tx: any,
    caretakerId: string,
  ) {
    const aggregate =
      await tx.feedback.aggregate({
        where: {
          caretakerId,
        },
        _avg: {
          rating: true,
        },
        _count: {
          rating: true,
        },
      });

    await tx.caretakerProfile.update({
      where: {
        id:
          caretakerId,
      },
      data: {
        rating:
          aggregate._avg.rating ??
          0,
        totalRatings:
          aggregate._count.rating,
      },
    });
  }

  private generateCode(
    prefix: string,
  ) {
    return `${prefix}-${randomBytes(
      4,
    )
      .toString('hex')
      .toUpperCase()}`;
  }
}
