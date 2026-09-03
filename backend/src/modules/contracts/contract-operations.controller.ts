import {
  Controller,
  Param,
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
  ContractOperationsService,
} from './contract-operations.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/contracts')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class ContractOperationsController {
  constructor(
    private readonly service:
      ContractOperationsService,
  ) {}

  @Post(':contractId/match-primary')
  matchPrimaryCaretaker(
    @Req() req: AuthenticatedRequest,
    @Param('contractId') contractId: string,
  ) {
    return this.service.matchPrimaryCaretaker(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  @Post(':contractId/sessions/:contractSessionId/match-relief')
  matchReliefCaretaker(
    @Req() req: AuthenticatedRequest,
    @Param('contractId') contractId: string,
    @Param('contractSessionId') contractSessionId: string,
  ) {
    return this.service.matchReliefCaretaker(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }

  @Post(':contractId/sessions/:contractSessionId/approve-relief')
  approveReliefCaretaker(
    @Req() req: AuthenticatedRequest,
    @Param('contractId') contractId: string,
    @Param('contractSessionId') contractSessionId: string,
  ) {
    return this.service.approveReliefCaretaker(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }

  @Post(':contractId/sessions/:contractSessionId/materialize')
  materializeContractSession(
    @Req() req: AuthenticatedRequest,
    @Param('contractId') contractId: string,
    @Param('contractSessionId') contractSessionId: string,
  ) {
    return this.service.materializeContractSession(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }
}
