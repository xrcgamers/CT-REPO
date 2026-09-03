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

import { UpdateCaretakerTransportModesDto } from './dto/update-caretaker-transport-modes.dto';
import { LocationService } from './location.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/caretaker/transport-modes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CARETAKER)
export class CaretakerTransportController {
  constructor(
    private readonly locationService: LocationService,
  ) {}

  @Get()
  getTransportModes(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.locationService.getCaretakerTransportModes(
      req.user.id,
    );
  }

  @Put()
  updateTransportModes(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateCaretakerTransportModesDto,
  ) {
    return this.locationService.updateCaretakerTransportModes(
      req.user.id,
      dto,
    );
  }
}
