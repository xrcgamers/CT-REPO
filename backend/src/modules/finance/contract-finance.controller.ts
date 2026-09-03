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
  ConfirmContractPaymentDto,
} from './dto/confirm-contract-payment.dto';
import {
  DeclareContractPaymentDto,
} from './dto/declare-contract-payment.dto';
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

@Controller('mobile/finance/contracts')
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

  @Get(':contractId/billing-periods')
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

  @Post(
    ':contractId/billing-periods/:periodId/declare-payment',
  )
  declarePayment(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Param('periodId')
    periodId: string,
    @Body()
    dto: DeclareContractPaymentDto,
  ) {
    return this.service.declarePayment(
      req.user.id,
      req.user.role,
      contractId,
      periodId,
      dto,
    );
  }

  @Post(
    'payments/:paymentId/confirm',
  )
  confirmPayment(
    @Req()
    req: AuthenticatedRequest,
    @Param('paymentId')
    paymentId: string,
    @Body()
    dto: ConfirmContractPaymentDto,
  ) {
    return this.service.confirmPayment(
      req.user.id,
      req.user.role,
      paymentId,
      dto,
    );
  }
}
