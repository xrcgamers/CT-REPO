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
  ConfirmPhysicalPaymentDto,
} from './dto/confirm-physical-payment.dto';
import {
  DeclarePhysicalPaymentDto,
} from './dto/declare-physical-payment.dto';
import {
  FinanceService,
} from './finance.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/finance')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class FinanceController {
  constructor(
    private readonly financeService:
      FinanceService,
  ) {}

  @Get('physical-payments')
  listMyPhysicalPayments(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.financeService
      .listMyPhysicalPayments(
        req.user.id,
        req.user.role,
      );
  }

  @Get('physical-payments/:paymentId')
  getPhysicalPayment(
    @Req()
    req: AuthenticatedRequest,
    @Param('paymentId')
    paymentId: string,
  ) {
    return this.financeService
      .getPhysicalPayment(
        req.user.id,
        req.user.role,
        paymentId,
      );
  }

  @Post(
    'sessions/:sessionId/physical-payment',
  )
  declarePhysicalPayment(
    @Req()
    req: AuthenticatedRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: DeclarePhysicalPaymentDto,
  ) {
    return this.financeService
      .declareBookingPhysicalPayment(
        req.user.id,
        req.user.role,
        sessionId,
        dto,
      );
  }

  @Post(
    'physical-payments/:paymentId/confirm',
  )
  confirmPhysicalPayment(
    @Req()
    req: AuthenticatedRequest,
    @Param('paymentId')
    paymentId: string,
    @Body()
    dto: ConfirmPhysicalPaymentDto,
  ) {
    return this.financeService
      .confirmPhysicalPayment(
        req.user.id,
        req.user.role,
        paymentId,
        dto,
      );
  }

  @Get('commission-obligations')
  listMyCommissionObligations(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.financeService
      .listMyCommissionObligations(
        req.user.id,
        req.user.role,
      );
  }
}
