import { RequestSessionFinishDto } from './dto/request-session-finish.dto';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';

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
  AddSessionActivityDto,
} from './dto/add-session-activity.dto';
import {
  ArriveSessionDto,
} from './dto/arrive-session.dto';
import {
  FlagSessionActivityDto,
} from './dto/flag-session-activity.dto';
import {
  VerifySessionPinDto,
} from './dto/verify-session-pin.dto';
import {
  RequestSessionExtensionDto,
} from './dto/request-session-extension.dto';
import {
  RemoveSessionActivityDto,
} from './dto/remove-session-activity.dto';
import {
  SessionService,
} from './session.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/sessions')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class SessionController {
  constructor(
    private readonly sessionService:
      SessionService,
  ) {}

  @Get(':sessionId')
  getSession(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
  ) {
    return this.sessionService
      .getSession(
        req.user.id,
        req.user.role,
        sessionId,
      );
  }

  @Post(':sessionId/en-route')
  markEnRoute(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
  ) {
    return this.sessionService
      .markEnRoute(
        req.user.id,
        req.user.role,
        sessionId,
      );
  }

  @Post(':sessionId/arrive')
  markArrived(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: ArriveSessionDto,
  ) {
    return this.sessionService
      .markArrived(
        req.user.id,
        req.user.role,
        sessionId,
        dto,
      );
  }

  @Post(':sessionId/start-pin')
  issueStartPin(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
  ) {
    return this.sessionService
      .issueStartPin(
        req.user.id,
        req.user.role,
        sessionId,
      );
  }

  @Post(':sessionId/verify-pin')
  verifyStartPin(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: VerifySessionPinDto,
  ) {
    return this.sessionService
      .verifyStartPin(
        req.user.id,
        req.user.role,
        sessionId,
        dto.pin,
      );
  }

  @Post(':sessionId/activities')
  addActivity(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: AddSessionActivityDto,
  ) {
    return this.sessionService
      .addActivity(
        req.user.id,
        req.user.role,
        sessionId,
        dto,
      );
  }

  @Post(
    ':sessionId/activities/:activityId/remove',
  )
  removeActivity(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Param('activityId')
    activityId: string,
    @Body()
    dto: RemoveSessionActivityDto,
  ) {
    return this.sessionService
      .removeActivity(
        req.user.id,
        req.user.role,
        sessionId,
        activityId,
        dto,
      );
  }

  @Post(
    ':sessionId/activities/:activityId/start',
  )
  startActivity(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Param('activityId')
    activityId: string,
  ) {
    return this.sessionService
      .startActivity(
        req.user.id,
        req.user.role,
        sessionId,
        activityId,
      );
  }

  @Post(
    ':sessionId/activities/:activityId/complete',
  )
  completeActivity(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Param('activityId')
    activityId: string,
  ) {
    return this.sessionService
      .completeActivity(
        req.user.id,
        req.user.role,
        sessionId,
        activityId,
      );
  }

  @Post(
    ':sessionId/activities/:activityId/flag',
  )
  flagActivity(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Param('activityId')
    activityId: string,
    @Body()
    dto: FlagSessionActivityDto,
  ) {
    return this.sessionService
      .flagActivity(
        req.user.id,
        req.user.role,
        sessionId,
        activityId,
        dto,
      );
  }


  @Post(':sessionId/extensions')
  requestExtension(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: RequestSessionExtensionDto,
  ) {
    return this.sessionService
      .requestExtension(
        req.user.id,
        req.user.role,
        sessionId,
        dto,
      );
  }

  @Post(
    ':sessionId/extensions/:extensionId/accept',
  )
  acceptExtension(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Param('extensionId')
    extensionId: string,
  ) {
    return this.sessionService
      .acceptExtension(
        req.user.id,
        req.user.role,
        sessionId,
        extensionId,
      );
  }

  @Post(
    ':sessionId/extensions/:extensionId/decline',
  )
  declineExtension(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Param('extensionId')
    extensionId: string,
  ) {
    return this.sessionService
      .declineExtension(
        req.user.id,
        req.user.role,
        sessionId,
        extensionId,
      );
  }

  @Post(':sessionId/request-finish')
  requestFinish(
    @Req() req: AuthenticatedRequest,
    @Param('sessionId') sessionId: string,
    @Body() dto: RequestSessionFinishDto,
  ) {
    return this.sessionService.requestFinish(
      req.user.id,
      req.user.role,
      sessionId,
      dto,
    );
  }

  @Post(':sessionId/confirm-completion')
  confirmCompletion(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
  ) {
    return this.sessionService
      .confirmCompletion(
        req.user.id,
        req.user.role,
        sessionId,
      );
  }
}
