import {
  Controller,
  Get,
  Param,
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
  ContractFinanceService,
} from './contract-finance.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller(
  'mobile/finance/contracts',
)
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class ContractFinanceController {
  constructor(
    private readonly service:
      ContractFinanceService,
  ) {}

  /*
   * Digital contract payments.
   *
   * The client pays CareTake.
   * There is no caretaker receipt-confirmation step.
   */
  @Get('payments')
  listMyPayments(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.listMyContractPayments(
      req.user.id,
      req.user.role,
    );
  }

  /*
   * Billing-period visibility remains available to contract
   * participants.
   *
   * Payment initiation itself is handled by the Flutterwave
   * contract controller:
   *
   * POST
   * /mobile/finance/contracts/overtime/...
   *
   * POST
   * /mobile/finance/contracts/overtime/:contractId/billing-periods/:periodId/pay
   *
   * depending on the registered Flutterwave controller prefix.
   */
  @Get(
    ':contractId/billing-periods',
  )
  listBillingPeriods(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,
  ) {
    return this.service.listBillingPeriods(
      req.user.id,
      req.user.role,
      contractId,
    );
  }
}
