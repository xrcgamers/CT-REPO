import {
  Controller,
  Param,
  Post,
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
  ContractPayoutDisbursementService,
} from './contract-payout-disbursement.service';

@Controller(
  'staff/finance/contract-payouts',
)
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
export class ContractPayoutDisbursementController {
  constructor(
    private readonly service:
      ContractPayoutDisbursementService,
  ) {}

  @Post(':payoutId/submit')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  submit(
    @Param('payoutId')
    payoutId:
      string,
  ) {
    return this.service
      .submit(
        payoutId,
      );
  }

  @Post(':payoutId/reconcile')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  reconcile(
    @Param('payoutId')
    payoutId:
      string,
  ) {
    return this.service
      .reconcile(
        payoutId,
      );
  }

  @Post(':payoutId/retry')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  retry(
    @Param('payoutId')
    payoutId:
      string,
  ) {
    return this.service
      .retry(
        payoutId,
      );
  }

  @Post('supplements/:supplementId/submit')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  submitSupplement(
    @Param('supplementId')
    supplementId:
      string,
  ) {
    return this.service
      .submitSupplement(
        supplementId,
      );
  }

  @Post('supplements/:supplementId/reconcile')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  reconcileSupplement(
    @Param('supplementId')
    supplementId:
      string,
  ) {
    return this.service
      .reconcileSupplement(
        supplementId,
      );
  }

  @Post('supplements/:supplementId/retry')
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  retrySupplement(
    @Param('supplementId')
    supplementId:
      string,
  ) {
    return this.service
      .retrySupplement(
        supplementId,
      );
  }
}
