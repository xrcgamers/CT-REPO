import { Module } from '@nestjs/common';

import {
  BullModule,
} from '@nestjs/bullmq';

import { RoutingModule } from '../routing/routing.module';
import { TransportModule } from '../transport/transport.module';
import { PricingModule } from '../pricing/pricing.module';

import { MatchingController } from './matching.controller';
import { MatchingProcessor } from './matching.processor';
import { MatchingQueueService } from './matching-queue.service';
import { MatchingService } from './matching.service';

import {
  MATCHING_QUEUE,
} from './matching.constants';

@Module({
  imports: [
    BullModule.registerQueue({
      name: MATCHING_QUEUE,
    }),
    RoutingModule,
    TransportModule,
    PricingModule,
  ],

  controllers: [
    MatchingController,
  ],

  providers: [
    MatchingService,
    MatchingQueueService,
    MatchingProcessor,
  ],

  exports: [
    MatchingService,
    MatchingQueueService,
  ],
})
export class MatchingModule {}
