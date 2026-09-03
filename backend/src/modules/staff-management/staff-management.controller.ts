import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
  StaffPermission,
} from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { InviteStaffDto } from './dto/invite-staff.dto';
import { StaffStatusActionDto } from './dto/staff-status-action.dto';
import { UpdateStaffPermissionsDto } from './dto/update-staff-permissions.dto';
import { StaffManagementService } from './staff-management.service';

type StaffRequest = {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
  ip?: string;
  headers: {
    'user-agent'?: string;
  };
};

@Controller('staff/staff-members')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
@StaffPermissions(
  StaffPermission.STAFF_MANAGE,
)
export class StaffManagementController {
  constructor(
    private readonly service: StaffManagementService,
  ) {}

  @Get()
  list(@Req() req: StaffRequest) {
    return this.service.list(req.user);
  }

  @Get(':id')
  getOne(
    @Req() req: StaffRequest,
    @Param('id') id: string,
  ) {
    return this.service.getOne(
      req.user,
      id,
    );
  }

  @Post('invite')
  invite(
    @Req() req: StaffRequest,
    @Body() dto: InviteStaffDto,
  ) {
    return this.service.invite(
      req.user,
      dto,
      {
        ipAddress: req.ip,
        userAgent:
          req.headers['user-agent'],
      },
    );
  }

  @Post(':id/resend-invite')
  resendInvite(
    @Req() req: StaffRequest,
    @Param('id') id: string,
  ) {
    return this.service.resendInvite(
      req.user,
      id,
      {
        ipAddress: req.ip,
        userAgent:
          req.headers['user-agent'],
      },
    );
  }

  @Post(':id/permissions')
  updatePermissions(
    @Req() req: StaffRequest,
    @Param('id') id: string,
    @Body()
    dto: UpdateStaffPermissionsDto,
  ) {
    return this.service.updatePermissions(
      req.user,
      id,
      dto,
      {
        ipAddress: req.ip,
        userAgent:
          req.headers['user-agent'],
      },
    );
  }

  @Post(':id/suspend')
  suspend(
    @Req() req: StaffRequest,
    @Param('id') id: string,
    @Body()
    dto: StaffStatusActionDto,
  ) {
    return this.service.suspend(
      req.user,
      id,
      dto,
      {
        ipAddress: req.ip,
        userAgent:
          req.headers['user-agent'],
      },
    );
  }

  @Post(':id/reactivate')
  reactivate(
    @Req() req: StaffRequest,
    @Param('id') id: string,
    @Body()
    dto: StaffStatusActionDto,
  ) {
    return this.service.reactivate(
      req.user,
      id,
      dto,
      {
        ipAddress: req.ip,
        userAgent:
          req.headers['user-agent'],
      },
    );
  }
}