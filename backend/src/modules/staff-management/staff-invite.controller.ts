import {
  Body,
  Controller,
  Post,
  Req,
} from '@nestjs/common';

import { ActivateStaffInviteDto } from './dto/activate-staff-invite.dto';
import { StaffManagementService } from './staff-management.service';

type PublicRequest = {
  ip?: string;
  headers: {
    'user-agent'?: string;
  };
};

@Controller('auth/staff')
export class StaffInviteController {
  constructor(
    private readonly service: StaffManagementService,
  ) {}

  @Post('activate-invite')
  activateInvite(
    @Req() req: PublicRequest,
    @Body() dto: ActivateStaffInviteDto,
  ) {
    return this.service.activateInvite(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
}