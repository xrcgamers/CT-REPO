import {
  Body,
  Controller,
  Get,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '@prisma/client';

import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

import { CaretakerAvailabilityService } from './caretaker-availability.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

interface UpdateAvailabilityBody {
  available: boolean;
}

@Controller('mobile/caretaker/availability')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CARETAKER)
export class CaretakerAvailabilityController {
  constructor(
    private readonly availabilityService:
      CaretakerAvailabilityService,
  ) {}

  @Get()
  getAvailability(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.availabilityService.getMyAvailability(
      req.user.id,
    );
  }

  @Put()
  updateAvailability(
    @Req() req: AuthenticatedRequest,
    @Body() body: UpdateAvailabilityBody,
  ) {
    return this.availabilityService.setMyAvailability(
      req.user.id,
      body.available === true,
    );
  }
}
