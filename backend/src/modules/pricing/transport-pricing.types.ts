import {
  Prisma,
  TransportMode,
} from '@prisma/client';

export interface TransportPricingInput {
  transportMode: TransportMode;
  routeDistanceMeters: number;
  estimatedTravelSeconds: number;

  /*
   * Required only for PUBLIC_TAXI.
   * Matching must provide explicit stages
   * once public-taxi stage resolution is wired.
   */
  originStage?: string;
  destinationStage?: string;
}

export interface TransportPricingQuote {
  pricingPolicyId: string;
  policyVersion: number;
  currency: string;

  transportMode: TransportMode;

  routeDistanceMeters: number;
  estimatedTravelSeconds: number;

  transportAmount: number;

  calculationDetails:
    Prisma.InputJsonValue;
}
