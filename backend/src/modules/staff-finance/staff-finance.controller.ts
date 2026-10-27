// CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
import {
  Body,
  Controller,
  Get,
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
  VerifyPayoutDestinationDto,
} from './dto/verify-payout-destination.dto';

import {
  RejectPayoutDestinationDto,
} from './dto/reject-payout-destination.dto';

import {
  ReleaseContractPayoutDto,
} from './dto/release-contract-payout.dto';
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

  @Get(
    'payout-destinations/pending',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  listPendingPayoutDestinations() {
    return this.service
      .listPendingPayoutDestinations();
  }

  @Post(
    'payout-destinations/:destinationId/verify',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  verifyPayoutDestination(
    @Req()
    req: StaffRequest,

    @Param('destinationId')
    destinationId: string,

    @Body()
    dto:
      VerifyPayoutDestinationDto,

    @Ip()
    ipAddress: string,

    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service
      .verifyPayoutDestination(
        req.user.id,
        destinationId,
        dto,
        {
          ipAddress,
          userAgent,
        },
      );
  }

  @Post(
    'payout-destinations/:destinationId/reject',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  rejectPayoutDestination(
    @Req()
    req: StaffRequest,

    @Param('destinationId')
    destinationId:
      string,

    @Body()
    dto:
      RejectPayoutDestinationDto,

    @Ip()
    ipAddress:
      string,

    @Headers('user-agent')
    userAgent?:
      string,
  ) {
    return this.service
      .rejectPayoutDestination(
        req.user.id,
        destinationId,
        dto,
        {
          ipAddress,
          userAgent,
        },
      );
  }

  @Get(
    'contract-payouts',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  listContractPayouts() {
    return this.service
      .listContractPayouts();
  }

  @Post(
    'contract-payouts/:payoutId/release',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  releaseContractPayout(
    @Req()
    req: StaffRequest,

    @Param('payoutId')
    payoutId: string,

    @Body()
    dto:
      ReleaseContractPayoutDto,

    @Ip()
    ipAddress: string,

    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service
      .releaseContractPayout(
        req.user.id,
        payoutId,
        dto,
        {
          ipAddress,
          userAgent,
        },
      );
  }

  @Post(
    'contract-payouts/supplements/:supplementId/release',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  releaseContractPayoutSupplement(
    @Req()
    req: StaffRequest,

    @Param('supplementId')
    supplementId:
      string,

    @Body()
    dto:
      ReleaseContractPayoutDto,

    @Ip()
    ipAddress:
      string,

    @Headers('user-agent')
    userAgent?:
      string,
  ) {
    return this.service
      .releaseContractPayoutSupplement(
        req.user.id,
        supplementId,
        dto,
        {
          ipAddress,
          userAgent,
        },
      );
  }

}
