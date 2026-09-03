import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../../auth/guards/jwt-auth.guard';
import {
  Roles,
} from '../../auth/decorators/roles.decorator';
import {
  RolesGuard,
} from '../../auth/guards/roles.guard';

import {
  InitiateCommissionPaymentDto,
} from './dto/initiate-commission-payment.dto';
import {
  FlutterwaveService,
} from './flutterwave.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller(
  'mobile/finance/commission-payments',
)
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CARETAKER,
)
export class FlutterwaveCommissionController {
  constructor(
    private readonly service:
      FlutterwaveService,
  ) {}

  @Get()
  list(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.listMyTransactions(
      req.user.id,
      req.user.role,
    );
  }

  @Post()
  initiate(
    @Req()
    req: AuthenticatedRequest,
    @Body()
    dto: InitiateCommissionPaymentDto,
  ) {
    return this.service.initiateCommissionPayment(
      req.user.id,
      req.user.role,
      dto,
    );
  }
}
