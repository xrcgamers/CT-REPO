import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  Roles,
} from '../auth/decorators/roles.decorator';
import {
  RolesGuard,
} from '../auth/guards/roles.guard';

import {
  ChatService,
} from './chat.service';
import {
  DeviceService,
} from './device.service';
import {
  RegisterDeviceDto,
} from './dto/register-device.dto';
import {
  SendMessageDto,
} from './dto/send-message.dto';
import {
  NotificationService,
} from './notification.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class CommunicationsController {
  constructor(
    private readonly notifications:
      NotificationService,
    private readonly devices:
      DeviceService,
    private readonly chat:
      ChatService,
  ) {}

  @Get('notifications')
  getNotifications(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.notifications.listForUser(
      req.user.id,
    );
  }

  @Patch(
    'notifications/:notificationId/read',
  )
  markNotificationRead(
    @Req()
    req: AuthenticatedRequest,
    @Param('notificationId')
    notificationId: string,
  ) {
    return this.notifications.markRead(
      req.user.id,
      notificationId,
    );
  }

  @Patch(
    'notifications/read-all',
  )
  markAllNotificationsRead(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.notifications.markAllRead(
      req.user.id,
    );
  }

  @Post('devices')
  registerDevice(
    @Req()
    req: AuthenticatedRequest,
    @Body()
    dto: RegisterDeviceDto,
  ) {
    return this.devices.register(
      req.user.id,
      dto,
    );
  }

  @Delete(
    'devices/:deviceId',
  )
  deactivateDevice(
    @Req()
    req: AuthenticatedRequest,
    @Param('deviceId')
    deviceId: string,
  ) {
    return this.devices.deactivate(
      req.user.id,
      deviceId,
    );
  }

  @Get('conversations')
  listConversations(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.chat.listMyConversations(
      req.user.id,
      req.user.role,
    );
  }

  @Get(
    'bookings/:bookingId/conversation',
  )
  getBookingConversation(
    @Req()
    req: AuthenticatedRequest,
    @Param('bookingId')
    bookingId: string,
  ) {
    return this.chat.getConversationForBooking(
      req.user.id,
      req.user.role,
      bookingId,
    );
  }

  @Get(
    'conversations/:conversationId/messages',
  )
  listMessages(
    @Req()
    req: AuthenticatedRequest,
    @Param('conversationId')
    conversationId: string,
  ) {
    return this.chat.listMessages(
      req.user.id,
      req.user.role,
      conversationId,
    );
  }

  @Post(
    'conversations/:conversationId/messages',
  )
  sendMessage(
    @Req()
    req: AuthenticatedRequest,
    @Param('conversationId')
    conversationId: string,
    @Body()
    dto: SendMessageDto,
  ) {
    return this.chat.sendMessage(
      req.user.id,
      req.user.role,
      conversationId,
      dto,
    );
  }

  @Patch(
    'conversations/:conversationId/read',
  )
  markMessagesRead(
    @Req()
    req: AuthenticatedRequest,
    @Param('conversationId')
    conversationId: string,
  ) {
    return this.chat.markRead(
      req.user.id,
      req.user.role,
      conversationId,
    );
  }
}
