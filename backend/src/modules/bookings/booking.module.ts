import { Module } from '@nestjs/common';

import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';

import { CareCircleModule } from '../care-circle/care-circle.module';
import { MatchingModule } from '../matching/matching.module';
import { PricingModule } from '../pricing/pricing.module';
import { ActivitiesModule } from '../activities/activities.module';
import { RateLimitGuard } from '../auth/guards/rate-limit.guard';

@Module({
  imports: [
    CareCircleModule,
    MatchingModule,
    PricingModule,
    ActivitiesModule,
  ],
  controllers: [BookingController],
  providers: [BookingService, RateLimitGuard],
  exports: [BookingService],
})
export class BookingModule {}
