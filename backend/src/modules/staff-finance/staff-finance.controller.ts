import {
  Body,
  Controller,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  StaffPermission,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  StaffPermissions,
} from '../staff-auth/decorators/staff-permissions.decorator';
import {
  StaffPermissionsGuard,
} from '../staff-auth/guards/staff-permissions.guard';
import {
  LedgerAdjustmentDto,
} from './dto/ledger-adjustment.dto';
import {
  ResolvePaymentDisputeDto,
} from './dto/resolve-payment-dispute.dto';
import {
  UpdateCommissionObligationDto,
} from './dto/update-commission-obligation.dto';
import {
  VerifyTransactionDto,
} from './dto/verify-transaction.dto';
import {
  StaffFinanceService,
} from './staff-finance.service';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff/finance')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
export class StaffFinanceController {
  constructor(
    private readonly service:
      StaffFinanceService,
  ) {}

  @Patch(
    'physical-payments/:paymentId/resolve-dispute',
  )
  @StaffPermissions(
    StaffPermission.PAYMENT_DISPUTE_MANAGE,
  )
  resolveDispute(
    @Req() req: StaffRequest,
    @Param('paymentId')
    paymentId: string,
    @Body()
    dto: ResolvePaymentDisputeDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.resolvePhysicalPaymentDispute(
      req.user.id,
      paymentId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Patch(
    'commission-obligations/:obligationId/status',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  updateCommission(
    @Req() req: StaffRequest,
    @Param('obligationId')
    obligationId: string,
    @Body()
    dto: UpdateCommissionObligationDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.updateCommissionObligation(
      req.user.id,
      obligationId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post('ledger/adjustments')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  createAdjustment(
    @Req() req: StaffRequest,
    @Body()
    dto: LedgerAdjustmentDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.createLedgerAdjustment(
      req.user.id,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(
    'transactions/:transactionId/verify',
  )
  @StaffPermissions(
    StaffPermission.PAYMENT_DISPUTE_MANAGE,
  )
  flagVerification(
    @Req() req: StaffRequest,
    @Param('transactionId')
    transactionId: string,
    @Body()
    dto: VerifyTransactionDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.flagTransactionForVerification(
      req.user.id,
      transactionId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }
}
