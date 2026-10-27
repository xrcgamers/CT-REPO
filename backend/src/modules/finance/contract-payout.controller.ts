import {
  Controller,
  Get,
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
  ContractPayoutQueryService,
} from './contract-payout-query.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller(
  'mobile/finance/contract-payouts',
)
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CARETAKER,
)
export class ContractPayoutController {
  constructor(
    private readonly service:
      ContractPayoutQueryService,
  ) {}

  @Get()
  listMine(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.listMyPayouts(
      req.user.id,
      req.user.role,
    );
  }
}
