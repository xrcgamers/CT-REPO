import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { UpdateCaretakerLocationDto } from './dto/update-caretaker-location.dto';

import { LocationService } from './location.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/caretaker/location')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(Role.CARETAKER)
export class LocationController {
  constructor(
    private readonly locationService:
      LocationService,
  ) {}

  @Post()
  updateLocation(
    @Req()
    req: AuthenticatedRequest,

    @Body()
    dto: UpdateCaretakerLocationDto,
  ) {
    return this.locationService
      .updateCaretakerOperationalLocation(
        req.user.id,
        dto,
      );
  }

  @Get('current')
  getCurrentLocation(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.locationService
      .getMyCurrentOperationalLocation(
        req.user.id,
      );
  }
}