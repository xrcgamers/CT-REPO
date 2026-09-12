import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
  StaffPermission,
} from '@prisma/client';

import {
  Roles,
} from '../auth/decorators/roles.decorator';
import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  RolesGuard,
} from '../auth/guards/roles.guard';
import {
  StaffPermissions,
} from '../staff-auth/decorators/staff-permissions.decorator';
import {
  StaffPermissionsGuard,
} from '../staff-auth/guards/staff-permissions.guard';

import {
  CreatePricingPolicyDto,
} from './dto/create-pricing-policy.dto';
import {
  PricingService,
} from './pricing.service';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff/pricing')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
  StaffPermissionsGuard,
)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@StaffPermissions(
  StaffPermission.PRICING_MANAGE,
)
export class StaffPricingController {
  constructor(
    private readonly pricingService:
      PricingService,
  ) {}

  @Get()
  async list() {
    return {
      success: true,
      data:
        await this.pricingService
          .listPolicies(),
    };
  }

  @Get('active')
  async active() {
    return {
      success: true,
      data:
        await this.pricingService
          .getActivePolicy(),
    };
  }

  @Post()
  async createDraft(
    @Req()
    req: StaffRequest,
    @Body()
    dto: CreatePricingPolicyDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return {
      success: true,
      data:
        await this.pricingService
          .createDraftPolicy(
            req.user.id,
            dto,
            {
              ipAddress,
              userAgent,
            },
          ),
    };
  }

  @Post(':policyId/activate')
  async activate(
    @Req()
    req: StaffRequest,
    @Param('policyId')
    policyId: string,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return {
      success: true,
      data:
        await this.pricingService
          .activatePolicy(
            req.user.id,
            policyId,
            {
              ipAddress,
              userAgent,
            },
          ),
    };
  }
}