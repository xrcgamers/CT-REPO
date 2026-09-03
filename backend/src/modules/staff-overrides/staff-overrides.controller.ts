import {
  Body,
  Controller,
  Headers,
  Ip,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  StaffPermission,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  StaffPermissions,
} from '../staff-auth/decorators/staff-permissions.decorator';
import {
  StaffPermissionsGuard,
} from '../staff-auth/guards/staff-permissions.guard';
import {
  ManualAssignDto,
} from './dto/manual-assign.dto';
import {
  StaffReasonDto,
} from './dto/staff-reason.dto';
import {
  StaffOverridesService,
} from './staff-overrides.service';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
export class StaffOverridesController {
  constructor(
    private readonly service:
      StaffOverridesService,
  ) {}

  @Post(
    'bookings/:bookingId/restart-matching',
  )
  @StaffPermissions(
    StaffPermission.MATCHING_MANAGE,
  )
  restartMatching(
    @Req() req: StaffRequest,
    @Param('bookingId')
    bookingId: string,
    @Body()
    dto: StaffReasonDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.restartMatching(
      req.user.id,
      bookingId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Post(
    'bookings/:bookingId/manual-assign',
  )
  @StaffPermissions(
    StaffPermission.BOOKING_OVERRIDE,
    StaffPermission.MATCHING_MANAGE,
  )
  manualAssign(
    @Req() req: StaffRequest,
    @Param('bookingId')
    bookingId: string,
    @Body()
    dto: ManualAssignDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.manualAssign(
      req.user.id,
      bookingId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Post(
    'bookings/:bookingId/cancel',
  )
  @StaffPermissions(
    StaffPermission.BOOKING_OVERRIDE,
  )
  cancelBooking(
    @Req() req: StaffRequest,
    @Param('bookingId')
    bookingId: string,
    @Body()
    dto: StaffReasonDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.cancelBooking(
      req.user.id,
      bookingId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Post(
    'sessions/:sessionId/start-override',
  )
  @StaffPermissions(
    StaffPermission.BOOKING_OVERRIDE,
  )
  startSession(
    @Req() req: StaffRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: StaffReasonDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.startSessionOverride(
      req.user.id,
      sessionId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Post(
    'sessions/:sessionId/complete-override',
  )
  @StaffPermissions(
    StaffPermission.BOOKING_OVERRIDE,
  )
  completeSession(
    @Req() req: StaffRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: StaffReasonDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.completeSessionOverride(
      req.user.id,
      sessionId,
      dto,
      { ipAddress, userAgent },
    );
  }
}
