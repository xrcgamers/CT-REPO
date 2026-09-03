import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentStatus,
  ConversationStatus,
  MessageSenderType,
  MessageType,
  Role,
} from '@prisma/client';

import {
  PrismaService,
} from '../../database/prisma.service';
import {
  SendMessageDto,
} from './dto/send-message.dto';

const POST_SESSION_CHAT_HOURS =
  24;

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma:
      PrismaService,
  ) {}

  async getConversationForBooking(
    userId: string,
    role: Role,
    bookingId: string,
  ) {
    const participant =
      await this.resolveParticipant(
        userId,
        role,
        bookingId,
      );

    const conversation =
      await this.ensureConversation(
        participant.bookingId,
        participant.clientId,
        participant.caretakerId,
      );

    await this.refreshConversationState(
      conversation.id,
    );

    return {
      success: true,
      data:
        await this.getConversationById(
          userId,
          role,
          conversation.id,
        ),
    };
  }

  async listMyConversations(
    userId: string,
    role: Role,
  ) {
    if (
      role === Role.CLIENT
    ) {
      const rows =
        await this.prisma.conversation.findMany({
          where: {
            clientId:
              userId,
          },
          include: {
            booking: {
              select: {
                publicCode: true,
                serviceType: true,
              },
            },
            caretaker: {
              select: {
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
            messages: {
              orderBy: {
                createdAt:
                  'desc',
              },
              take: 1,
            },
          },
          orderBy: {
            updatedAt:
              'desc',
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
        await this.prisma.conversation.findMany({
          where: {
            caretakerId:
              caretaker.id,
          },
          include: {
            booking: {
              select: {
                publicCode: true,
                serviceType: true,
              },
            },
            client: {
              select: {
                firstName: true,
                lastName: true,
                profilePhoto: true,
              },
            },
            messages: {
              orderBy: {
                createdAt:
                  'desc',
              },
              take: 1,
            },
          },
          orderBy: {
            updatedAt:
              'desc',
          },
        });

      return {
        success: true,
        data: rows,
      };
    }

    throw new ForbiddenException(
      'Chat is only available to clients and caretakers',
    );
  }

  async listMessages(
    userId: string,
    role: Role,
    conversationId:
      string,
  ) {
    const conversation =
      await this.getConversationById(
        userId,
        role,
        conversationId,
      );

    await this.refreshConversationState(
      conversation.id,
    );

    const messages =
      await this.prisma.message.findMany({
        where: {
          conversationId:
            conversation.id,
        },
        orderBy: {
          createdAt:
            'asc',
        },
        take: 500,
      });

    return {
      success: true,
      data: {
        conversation,
        messages,
      },
    };
  }

  async sendMessage(
    userId: string,
    role: Role,
    conversationId:
      string,
    dto: SendMessageDto,
  ) {
    if (
      dto.type !==
        MessageType.TEXT &&
      dto.type !==
        MessageType.QUICK_REPLY
    ) {
      throw new BadRequestException(
        'Mobile participants may only send TEXT or QUICK_REPLY messages',
      );
    }

    const conversation =
      await this.getConversationById(
        userId,
        role,
        conversationId,
      );

    const status =
      await this.refreshConversationState(
        conversation.id,
      );

    if (
      status !==
      ConversationStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'This conversation is read-only',
      );
    }

    const body =
      dto.body.trim();

    if (!body) {
      throw new BadRequestException(
        'Message body is required',
      );
    }

    const senderType =
      role === Role.CLIENT
        ? MessageSenderType.CLIENT
        : MessageSenderType.CARETAKER;

    const message =
      await this.prisma.message.create({
        data: {
          conversationId:
            conversation.id,
          senderId:
            userId,
          senderType,
          type:
            dto.type,
          body,
        },
      });

    return {
      success: true,
      data:
        message,
    };
  }

  async markRead(
    userId: string,
    role: Role,
    conversationId:
      string,
  ) {
    await this.getConversationById(
      userId,
      role,
      conversationId,
    );

    const senderType =
      role === Role.CLIENT
        ? MessageSenderType.CLIENT
        : MessageSenderType.CARETAKER;

    const result =
      await this.prisma.message.updateMany({
        where: {
          conversationId,
          senderType: {
            not:
              senderType,
          },
          readAt: null,
        },
        data: {
          readAt:
            new Date(),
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

  async addSystemMessage(
    bookingId: string,
    body: string,
  ) {
    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id:
            bookingId,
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

    if (
      !booking ||
      !booking.assignments[0]
    ) {
      return null;
    }

    const conversation =
      await this.ensureConversation(
        booking.id,
        booking.clientId,
        booking.assignments[0]
          .caretakerId,
      );

    return this.prisma.message.create({
      data: {
        conversationId:
          conversation.id,
        senderId:
          null,
        senderType:
          MessageSenderType.SYSTEM,
        type:
          MessageType.SYSTEM,
        body,
      },
    });
  }

  private async resolveParticipant(
    userId: string,
    role: Role,
    bookingId: string,
  ) {
    const booking =
      await this.prisma.booking.findUnique({
        where: {
          id:
            bookingId,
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

    const assignment =
      booking.assignments[0];

    if (!assignment) {
      throw new BadRequestException(
        'Chat becomes available after a caretaker is assigned',
      );
    }

    if (
      role === Role.CLIENT
    ) {
      if (
        booking.clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'This booking does not belong to you',
        );
      }
    } else if (
      role ===
      Role.CARETAKER
    ) {
      const caretaker =
        await this.getCaretaker(
          userId,
        );

      if (
        assignment.caretakerId !==
        caretaker.id
      ) {
        throw new ForbiddenException(
          'You are not assigned to this booking',
        );
      }
    } else {
      throw new ForbiddenException(
        'Chat is only available to clients and caretakers',
      );
    }

    return {
      bookingId:
        booking.id,
      clientId:
        booking.clientId,
      caretakerId:
        assignment.caretakerId,
    };
  }

  private async ensureConversation(
    bookingId: string,
    clientId: string,
    caretakerId: string,
  ) {
    return this.prisma.conversation.upsert({
      where: {
        bookingId,
      },
      create: {
        bookingId,
        clientId,
        caretakerId,
        status:
          ConversationStatus.ACTIVE,
      },
      update: {},
    });
  }

  private async getConversationById(
    userId: string,
    role: Role,
    conversationId:
      string,
  ) {
    const conversation =
      await this.prisma.conversation.findUnique({
        where: {
          id:
            conversationId,
        },
        include: {
          booking: {
            include: {
              session: {
                select: {
                  completedAt:
                    true,
                },
              },
            },
          },
        },
      });

    if (!conversation) {
      throw new NotFoundException(
        'Conversation not found',
      );
    }

    if (
      role === Role.CLIENT
    ) {
      if (
        conversation.clientId !==
        userId
      ) {
        throw new ForbiddenException(
          'You do not have access to this conversation',
        );
      }
    } else if (
      role === Role.CARETAKER
    ) {
      const caretaker =
        await this.getCaretaker(
          userId,
        );

      if (
        conversation.caretakerId !==
        caretaker.id
      ) {
        throw new ForbiddenException(
          'You do not have access to this conversation',
        );
      }
    } else {
      throw new ForbiddenException(
        'You do not have access to this conversation',
      );
    }

    return conversation;
  }

  private async refreshConversationState(
    conversationId:
      string,
  ) {
    const conversation =
      await this.prisma.conversation.findUnique({
        where: {
          id:
            conversationId,
        },
        include: {
          booking: {
            include: {
              session: {
                select: {
                  completedAt:
                    true,
                },
              },
            },
          },
        },
      });

    if (!conversation) {
      throw new NotFoundException(
        'Conversation not found',
      );
    }

    if (
      conversation.status ===
      ConversationStatus.CLOSED
    ) {
      return ConversationStatus.CLOSED;
    }

    const completedAt =
      conversation.booking
        .session
        ?.completedAt;

    if (!completedAt) {
      if (
        conversation.status !==
        ConversationStatus.ACTIVE
      ) {
        await this.prisma.conversation.update({
          where: {
            id:
              conversation.id,
          },
          data: {
            status:
              ConversationStatus.ACTIVE,
            writableUntil:
              null,
          },
        });
      }

      return ConversationStatus.ACTIVE;
    }

    const writableUntil =
      new Date(
        completedAt.getTime() +
          POST_SESSION_CHAT_HOURS *
            60 *
            60 *
            1000,
      );

    const shouldBeReadOnly =
      Date.now() >
      writableUntil.getTime();

    const desiredStatus =
      shouldBeReadOnly
        ? ConversationStatus.READ_ONLY
        : ConversationStatus.ACTIVE;

    if (
      conversation.status !==
        desiredStatus ||
      !conversation.writableUntil ||
      conversation.writableUntil.getTime() !==
        writableUntil.getTime()
    ) {
      await this.prisma.conversation.update({
        where: {
          id:
            conversation.id,
        },
        data: {
          status:
            desiredStatus,
          writableUntil,
        },
      });
    }

    return desiredStatus;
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
        },
      });

    if (!caretaker) {
      throw new NotFoundException(
        'Caretaker profile not found',
      );
    }

    return caretaker;
  }
}
