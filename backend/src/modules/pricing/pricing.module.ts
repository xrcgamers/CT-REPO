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

@Module({
  controllers: [
    PricingController,
    StaffPricingController,
  ],

  providers: [
    PricingService,
    TransportPricingService,
  ],

  exports: [
    PricingService,
    TransportPricingService,
  ],
})
export class PricingModule {}
