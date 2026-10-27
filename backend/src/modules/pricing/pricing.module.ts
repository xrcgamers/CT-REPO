import { ServiceDefinitionAdminService } from './service-definition-admin.service';
import { ServiceDefinitionAdminController } from './service-definition-admin.controller';
import { PricingPolicyWorkspaceService } from './pricing-policy-workspace.service';
import { PricingPolicyWorkspaceController } from './pricing-policy-workspace.controller';
import { ClientWorkspaceDefinitionController } from './client-workspace-definition.controller';
import { ClientWorkspaceDefinitionService } from './client-workspace-definition.service';
import {
  Module,
} from '@nestjs/common';

import {
  PricingController,
} from './pricing.controller';

import {
  PricingService,
} from './pricing.service';

import {
  StaffPricingController,
} from './staff-pricing.controller';

import {
  TransportPricingService,
} from './transport-pricing.service';

import { DistanceAllowanceService } from './distance-allowance.service';

@Module({
  controllers: [
    ServiceDefinitionAdminController,
    PricingPolicyWorkspaceController,
    ClientWorkspaceDefinitionController,
    PricingController,
    StaffPricingController,
  ],

  providers: [
    ServiceDefinitionAdminService,
    PricingPolicyWorkspaceService,
    ClientWorkspaceDefinitionService,
    PricingService,
    TransportPricingService,
    DistanceAllowanceService,
  ],

  exports: [
    PricingService,
    TransportPricingService,
    DistanceAllowanceService,
  ],
})
export class PricingModule {}
