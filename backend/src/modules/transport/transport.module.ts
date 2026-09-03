import { Module } from '@nestjs/common';

import { PricingModule } from '../pricing/pricing.module';
import { RoutingModule } from '../routing/routing.module';

import { TaxiNetworkService } from './taxi-network.service';
import { TransportJourneyPlannerService } from './transport-journey-planner.service';
import { TransportJourneyScoringService } from './transport-journey-scoring.service';

@Module({
  imports: [
    RoutingModule,
    PricingModule,
  ],

  providers: [
  TaxiNetworkService,
  TransportJourneyPlannerService,
  TransportJourneyScoringService,
],

exports: [
  TaxiNetworkService,
  TransportJourneyPlannerService,
  TransportJourneyScoringService,
],
})
export class TransportModule {}