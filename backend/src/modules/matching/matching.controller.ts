import {
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '@prisma/client';

import { MatchingService } from './matching.service';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/caretaker/assignments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CARETAKER)
export class MatchingController {
  constructor(
    private readonly matchingService: MatchingService,
  ) {}

  @Get()
listMyAssignments(
  @Req() req: AuthenticatedRequest,
) {
  return this.matchingService.listCaretakerAssignments(
    req.user.id,
  );
}

  @Get('offers')
  listMyOffers(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.matchingService.listCaretakerOffers(
      req.user.id,
    );
  }

  @Post(':attemptId/accept')
  acceptOffer(
    @Req() req: AuthenticatedRequest,
    @Param('attemptId') attemptId: string,
  ) {
    return this.matchingService.acceptOffer(
      req.user.id,
      attemptId,
    );
  }

  @Post(':attemptId/decline')
  declineOffer(
    @Req() req: AuthenticatedRequest,
    @Param('attemptId') attemptId: string,
  ) {
    return this.matchingService.declineOffer(
      req.user.id,
      attemptId,
    );
  }
}