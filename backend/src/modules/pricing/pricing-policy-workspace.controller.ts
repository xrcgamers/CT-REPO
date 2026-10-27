// CARETAKE_PRICING_REACTIVATION_V1
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ServiceType,
  StaffPermission,
} from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { PricingPolicyWorkspaceService } from './pricing-policy-workspace.service';

@Controller('staff/pricing')
@UseGuards(JwtAuthGuard, StaffPermissionsGuard)
@StaffPermissions(StaffPermission.PRICING_MANAGE)
export class PricingPolicyWorkspaceController {
  constructor(
    private readonly workspace: PricingPolicyWorkspaceService,
  ) {}

  @Get(':policyId/workspace')
  get(@Param('policyId') policyId: string) {
    return this.workspace.get(policyId);
  }

  @Patch(':policyId/workspace/settings')
  settings(
    @Param('policyId') policyId: string,
    @Body()
    body: {
      name?: string | null;
      maximumCombinedDiscountPercent?: number | null;
    },
  ) {
    return this.workspace.updateSettings(policyId, body);
  }

  @Patch(':policyId/workspace/services/:serviceType')
  servicePolicy(
    @Param('policyId') policyId: string,
    @Param('serviceType') serviceType: ServiceType,
    @Body() body: any,
  ) {
    return this.workspace.upsertServicePolicy(
      policyId,
      serviceType,
      body,
    );
  }

  @Post(':policyId/workspace/factors')
  createFactor(
    @Param('policyId') policyId: string,
    @Body() body: any,
  ) {
    return this.workspace.createFactor(policyId, body);
  }

  @Patch(':policyId/workspace/factors/:factorId')
  updateFactor(
    @Param('policyId') policyId: string,
    @Param('factorId') factorId: string,
    @Body() body: any,
  ) {
    return this.workspace.updateFactor(
      policyId,
      factorId,
      body,
    );
  }

  @Delete(':policyId/workspace/factors/:factorId')
  removeFactor(
    @Param('policyId') policyId: string,
    @Param('factorId') factorId: string,
  ) {
    return this.workspace.removeFactor(
      policyId,
      factorId,
    );
  }

  @Patch(':policyId/workspace/contract-durations')
  contractDurations(
    @Param('policyId') policyId: string,
    @Body() body: { rows: any[] },
  ) {
    return this.workspace.replaceContractDurations(
      policyId,
      body.rows ?? [],
    );
  }

  @Post(':policyId/workspace/discounts')
  createDiscount(
    @Param('policyId') policyId: string,
    @Body() body: any,
  ) {
    return this.workspace.createDiscount(
      policyId,
      body,
    );
  }

  @Patch(':policyId/workspace/discounts/:discountId')
  updateDiscount(
    @Param('policyId') policyId: string,
    @Param('discountId') discountId: string,
    @Body() body: any,
  ) {
    return this.workspace.updateDiscount(
      policyId,
      discountId,
      body,
    );
  }

  @Delete(':policyId/workspace/discounts/:discountId')
  removeDiscount(
    @Param('policyId') policyId: string,
    @Param('discountId') discountId: string,
  ) {
    return this.workspace.removeDiscount(
      policyId,
      discountId,
    );
  }

  @Post(':policyId/workspace/clone')
  cloneComplete(
    @Req()
    req: {
      user: {
        id: string;
      };
    },
    @Param('policyId')
    policyId: string,
  ) {
    return this.workspace.cloneCompletePolicy(
      policyId,
      req.user.id,
    );
  }

  @Post(':policyId/workspace/reactivate')
  reactivateRetired(
    @Req()
    req: {
      user: {
        id: string;
      };
    },
    @Param('policyId')
    policyId: string,
  ) {
    return this.workspace.reactivateRetiredPolicy(
      policyId,
      req.user.id,
    );
  }


  @Post(':policyId/workspace/activate')
  activateWorkspace(
    @Req()
    req: {
      user: {
        id: string;
      };
    },
    @Param('policyId')
    policyId: string,
  ) {
    return this.workspace.activateWorkspacePolicy(
      policyId,
      req.user.id,
    );
  }


  @Patch(':policyId/workspace/production-controls')
  productionControls(
    @Param('policyId')
    policyId: string,
    @Body()
    body: any,
  ) {
    return this.workspace.updateProductionControls(
      policyId,
      body,
    );
  }

}
