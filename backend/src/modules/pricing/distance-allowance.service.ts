import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PricingService } from './pricing.service';
import {
  DistanceAllowanceRules,
  parseDistanceAllowanceRules,
} from './distance-allowance.rules';

export interface DistanceAllowanceQuote {
  eligible: boolean;
  pricingPolicyId: string;
  pricingPolicyVersion: number;
  currency: string;
  distanceMeters: number;
  distanceBand: string | null;
  clientTransportAmount: number;
  caretakeTransportSubsidy: number;
  caretakerTransportAllowance: number;
  maxMatchingDistanceKm: number;
  caretakerOfferTimeoutSeconds: number;
  clientSearchCycleSeconds: number;
}

@Injectable()
export class DistanceAllowanceService {
  constructor(
    private readonly pricingService: PricingService,
  ) {}

  async getActiveRules() {
    const policy = await this.pricingService.getActivePolicy();
    const rules = parseDistanceAllowanceRules(policy.transportPricingRules);

    return {
      policy,
      rules,
    };
  }

  async quote(distanceMeters: number): Promise<DistanceAllowanceQuote> {
    if (
      typeof distanceMeters !== 'number' ||
      !Number.isFinite(distanceMeters) ||
      distanceMeters < 0
    ) {
      throw new BadRequestException({
        code: 'INVALID_MATCHING_DISTANCE',
        message: 'We could not calculate the caretaker distance. Please retry the search.',
      });
    }

    const { policy, rules } = await this.getActiveRules();
    const distanceKm = distanceMeters / 1000;

    const band = rules.bands.find((candidate, index) => {
      if (index === 0) return distanceKm >= 0 && distanceKm <= candidate.maxDistanceKm;
      return (
        distanceKm > candidate.minDistanceKm &&
        distanceKm <= candidate.maxDistanceKm
      );
    });

    if (!band) {
      return {
        eligible: false,
        pricingPolicyId: policy.id,
        pricingPolicyVersion: policy.version,
        currency: policy.currency,
        distanceMeters: Math.round(distanceMeters),
        distanceBand: null,
        clientTransportAmount: 0,
        caretakeTransportSubsidy: 0,
        caretakerTransportAllowance: 0,
        maxMatchingDistanceKm: rules.maxMatchingDistanceKm,
        caretakerOfferTimeoutSeconds: rules.caretakerOfferTimeoutSeconds,
        clientSearchCycleSeconds: rules.clientSearchCycleSeconds,
      };
    }

    return {
      eligible: true,
      pricingPolicyId: policy.id,
      pricingPolicyVersion: policy.version,
      currency: policy.currency,
      distanceMeters: Math.round(distanceMeters),
      distanceBand:
        band.minDistanceKm === 0
          ? '0-3_KM'
          : `${band.minDistanceKm}-${band.maxDistanceKm}_KM`,
      clientTransportAmount: band.clientTransportAmount,
      caretakeTransportSubsidy: band.caretakeTransportSubsidy,
      caretakerTransportAllowance: band.caretakerTransportAllowance,
      maxMatchingDistanceKm: rules.maxMatchingDistanceKm,
      caretakerOfferTimeoutSeconds: rules.caretakerOfferTimeoutSeconds,
      clientSearchCycleSeconds: rules.clientSearchCycleSeconds,
    };
  }
}
