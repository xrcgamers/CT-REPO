import { Module } from '@nestjs/common';

import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';

import { MatchingModule } from '../matching/matching.module';
import { PricingModule } from '../pricing/pricing.module';

@Module({
  imports: [
    MatchingModule,
    PricingModule,
  ],
  controllers: [BookingController],
  providers: [BookingService],
  exports: [BookingService],
})
export class BookingModule {}
