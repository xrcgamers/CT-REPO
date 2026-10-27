// CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
import {
  Body,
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
} from '../../auth/guards/jwt-auth.guard';

import {
  Roles,
} from '../../auth/decorators/roles.decorator';

import {
  RolesGuard,
} from '../../auth/guards/roles.guard';

import {
  InitiateContractOvertimePaymentDto,
} from './dto/initiate-contract-overtime-payment.dto';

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
  'mobile/finance/contracts/payments',
)
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
)
export class FlutterwaveContractController {
  constructor(
    private readonly service:
      FlutterwaveService,
  ) {}
  /*
   * CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
   *
   * Client funds the full immutable contract amount before
   * primary caretaker matching begins.
   */
  @Post(
    ':contractId/pay',
  )
  initiateUpfrontContractPayment(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,

    @Body()
    dto:
      InitiateContractOvertimePaymentDto,
  ) {
    return this.service
      .initiateContractUpfrontPayment(
        req.user.id,
        req.user.role,
        contractId,
        dto.paymentEmail,
      );
  }



  @Post(
    'overtime/:overtimeChargeId/pay',
  )
  initiateOvertimePayment(
    @Req()
    req: AuthenticatedRequest,

    @Param('overtimeChargeId')
    overtimeChargeId: string,

    @Body()
    dto:
      InitiateContractOvertimePaymentDto,
  ) {
    return this.service
      .initiateContractOvertimePayment(
        req.user.id,
        req.user.role,
        overtimeChargeId,
        dto,
      );
  }

  @Post(
    ':contractId/billing-periods/:periodId/pay',
  )
  initiateContractBillingPeriodPayment(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,

    @Param('periodId')
    periodId: string,

    @Body()
    dto:
      InitiateContractOvertimePaymentDto,
  ) {
    return this.service
      .initiateContractBillingPeriodPayment(
        req.user.id,
        req.user.role,
        contractId,
        periodId,
        dto.paymentEmail,
      );
  }
}
