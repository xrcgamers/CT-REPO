import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';

import {
  Prisma,
  TransportMode,
} from '@prisma/client';

import {
  PricingService,
} from './pricing.service';

import {
  TransportPricingInput,
  TransportPricingQuote,
} from './transport-pricing.types';

interface BodaRules {
  enabled: boolean;
  minimumFare: number | null;
  baseFare: number | null;
  perKm: number | null;
  perMinute: number | null;
}

interface OwnTransportRules {
  enabled: boolean;
  minimumFare: number | null;
  perKm: number | null;
}

interface PublicTaxiFareBand {
  maxDistanceKm: number;
  fare: number;
}

interface PublicTaxiRules {
  enabled: boolean;
  fareBands: PublicTaxiFareBand[];
}

interface TransportPricingRules {
  BODA: BodaRules;
  OWN_TRANSPORT: OwnTransportRules;
  PUBLIC_TAXI: PublicTaxiRules;
}

@Injectable()
export class TransportPricingService {
  constructor(
    private readonly pricingService:
      PricingService,
  ) {}

  async calculate(
    input: TransportPricingInput,
  ): Promise<TransportPricingQuote> {
    this.validateRouteMetrics(input);

    const policy =
      await this.pricingService.getActivePolicy();

    const rules =
      this.parseRules(
        policy.transportPricingRules,
      );

    if (!rules) {
      throw new BadRequestException(
        'Transport pricing is not configured in the active pricing policy',
      );
    }

    const transportAmount =
      this.calculateAmount(
        input,
        rules,
      );

    return {
      pricingPolicyId:
        policy.id,

      policyVersion:
        policy.version,

      currency:
        policy.currency,

      transportMode:
        input.transportMode,

      routeDistanceMeters:
        input.routeDistanceMeters,

      estimatedTravelSeconds:
        input.estimatedTravelSeconds,

      transportAmount,

      calculationDetails: {
        pricingPolicyId:
          policy.id,

        pricingPolicyVersion:
          policy.version,

        transportMode:
          input.transportMode,

        routeDistanceMeters:
          input.routeDistanceMeters,

        estimatedTravelSeconds:
          input.estimatedTravelSeconds,

        publicTaxiDistanceKm:
          input.transportMode ===
          TransportMode.PUBLIC_TAXI
            ? input.routeDistanceMeters /
              1000
            : null,

        transportAmount,

        calculation:
          'TRANSPORT',

        rounding:
          'FINAL_UGX_NEAREST_INTEGER',
      },
    };
  }

  private calculateAmount(
    input: TransportPricingInput,
    rules: TransportPricingRules,
  ) {
    switch (
      input.transportMode
    ) {
      case TransportMode.BODA:
        return this.calculateBoda(
          input,
          rules.BODA,
        );

      case TransportMode.OWN_TRANSPORT:
        return this.calculateOwnTransport(
          input,
          rules.OWN_TRANSPORT,
        );

      case TransportMode.PUBLIC_TAXI:
        return this.calculatePublicTaxi(
          input,
          rules.PUBLIC_TAXI,
        );

      default: {
        const exhaustive:
          never =
          input.transportMode;

        throw new BadRequestException(
          `Unsupported transport mode: ${String(exhaustive)}`,
        );
      }
    }
  }

  private calculateBoda(
    input: TransportPricingInput,
    rules: BodaRules,
  ) {
    if (!rules.enabled) {
      throw new BadRequestException(
        'Boda transport pricing is disabled',
      );
    }

    if (
      rules.minimumFare === null ||
      rules.baseFare === null ||
      rules.perKm === null ||
      rules.perMinute === null
    ) {
      throw new BadRequestException(
        'Boda transport pricing is incomplete',
      );
    }

    const distanceKm =
      input.routeDistanceMeters /
      1000;

    const durationMinutes =
      input.estimatedTravelSeconds /
      60;

    const calculated =
      rules.baseFare +
      distanceKm *
        rules.perKm +
      durationMinutes *
        rules.perMinute;

    return Math.round(
      Math.max(
        rules.minimumFare,
        calculated,
      ),
    );
  }

  private calculateOwnTransport(
    input: TransportPricingInput,
    rules: OwnTransportRules,
  ) {
    if (!rules.enabled) {
      throw new BadRequestException(
        'Own-transport pricing is disabled',
      );
    }

    if (
      rules.minimumFare === null ||
      rules.perKm === null
    ) {
      throw new BadRequestException(
        'Own-transport pricing is incomplete',
      );
    }

    const distanceKm =
      input.routeDistanceMeters /
      1000;

    const calculated =
      distanceKm *
      rules.perKm;

    return Math.round(
      Math.max(
        rules.minimumFare,
        calculated,
      ),
    );
  }

  private calculatePublicTaxi(
    input: TransportPricingInput,
    rules: PublicTaxiRules,
  ) {
    if (!rules.enabled) {
      throw new BadRequestException(
        'Public-taxi pricing is disabled',
      );
    }

    const distanceKm =
      input.routeDistanceMeters /
      1000;

    /*
     * Fare bands are inclusive upper bounds.
     * Each boarded taxi leg is priced independently
     * by the planner, so this method prices only the
     * distance supplied for this leg.
     *
     * We deliberately do not extrapolate beyond the
     * largest configured band. An unpriceable taxi leg
     * is rejected by the planner without crashing the
     * overall matching process.
     */
    const band =
      rules.fareBands.find(
        (candidate) =>
          distanceKm <=
          candidate.maxDistanceKm,
      );

    if (!band) {
      throw new BadRequestException(
        'No public-taxi fare band is configured for this distance',
      );
    }

    return band.fare;
  }

  private parseRules(
    value: Prisma.JsonValue | null,
  ): TransportPricingRules | null {
    if (
      value === null ||
      typeof value !==
        'object' ||
      Array.isArray(value)
    ) {
      return null;
    }

    const root =
      value as Record<
        string,
        unknown
      >;

    const boda =
      this.parseBodaRules(
        root.BODA,
      );

    const ownTransport =
      this.parseOwnTransportRules(
        root.OWN_TRANSPORT,
      );

    const publicTaxi =
      this.parsePublicTaxiRules(
        root.PUBLIC_TAXI,
      );

    if (
      !boda ||
      !ownTransport ||
      !publicTaxi
    ) {
      throw new BadRequestException(
        'Transport pricing rules in the active policy are invalid',
      );
    }

    return {
      BODA: boda,
      OWN_TRANSPORT:
        ownTransport,
      PUBLIC_TAXI:
        publicTaxi,
    };
  }

  private parseBodaRules(
    value: unknown,
  ): BodaRules | null {
    if (
      !this.isRecord(value) ||
      typeof value.enabled !==
        'boolean'
    ) {
      return null;
    }

    return {
      enabled:
        value.enabled,

      minimumFare:
        this.nullableMoney(
          value.minimumFare,
        ),

      baseFare:
        this.nullableMoney(
          value.baseFare,
        ),

      perKm:
        this.nullableMoney(
          value.perKm,
        ),

      perMinute:
        this.nullableMoney(
          value.perMinute,
        ),
    };
  }

  private parseOwnTransportRules(
    value: unknown,
  ): OwnTransportRules | null {
    if (
      !this.isRecord(value) ||
      typeof value.enabled !==
        'boolean'
    ) {
      return null;
    }

    return {
      enabled:
        value.enabled,

      minimumFare:
        this.nullableMoney(
          value.minimumFare,
        ),

      perKm:
        this.nullableMoney(
          value.perKm,
        ),
    };
  }

  private parsePublicTaxiRules(
    value: unknown,
  ): PublicTaxiRules | null {
    if (
      !this.isRecord(value) ||
      typeof value.enabled !==
        'boolean' ||
      !Array.isArray(
        value.fareBands,
      )
    ) {
      return null;
    }

    const fareBands:
      PublicTaxiFareBand[] = [];

    let previousMaxDistanceKm =
      0;

    for (
      const candidate of
      value.fareBands
    ) {
      if (
        !this.isRecord(
          candidate,
        ) ||
        typeof candidate.maxDistanceKm !==
          'number' ||
        !Number.isFinite(
          candidate.maxDistanceKm,
        ) ||
        candidate.maxDistanceKm <=
          0 ||
        candidate.maxDistanceKm <=
          previousMaxDistanceKm ||
        !this.isNonNegativeInteger(
          candidate.fare,
        )
      ) {
        return null;
      }

      fareBands.push({
        maxDistanceKm:
          candidate.maxDistanceKm,
        fare:
          candidate.fare,
      });

      previousMaxDistanceKm =
        candidate.maxDistanceKm;
    }

    if (
      value.enabled &&
      fareBands.length === 0
    ) {
      return null;
    }

    return {
      enabled:
        value.enabled,
      fareBands,
    };
  }

  private validateRouteMetrics(
    input: TransportPricingInput,
  ) {
    if (
      !Number.isFinite(
        input.routeDistanceMeters,
      ) ||
      input.routeDistanceMeters <
        0
    ) {
      throw new BadRequestException(
        'Route distance must be a non-negative number',
      );
    }

    if (
      !Number.isFinite(
        input.estimatedTravelSeconds,
      ) ||
      input.estimatedTravelSeconds <
        0
    ) {
      throw new BadRequestException(
        'Estimated travel time must be a non-negative number',
      );
    }
  }

  private nullableMoney(
    value: unknown,
  ): number | null {
    if (
      value === null ||
      value === undefined
    ) {
      return null;
    }

    if (
      !this.isNonNegativeInteger(
        value,
      )
    ) {
      throw new BadRequestException(
        'Transport pricing monetary values must be non-negative whole UGX amounts',
      );
    }

    return value;
  }

  private isNonNegativeInteger(
    value: unknown,
  ): value is number {
    return (
      typeof value ===
        'number' &&
      Number.isInteger(
        value,
      ) &&
      value >= 0
    );
  }

  private isRecord(
    value: unknown,
  ): value is Record<
    string,
    any
  > {
    return (
      value !== null &&
      typeof value ===
        'object' &&
      !Array.isArray(
        value,
      )
    );
  }

}
