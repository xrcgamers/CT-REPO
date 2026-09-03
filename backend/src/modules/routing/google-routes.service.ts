import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { TransportMode } from '@prisma/client';

import {
  RouteEstimate,
  RouteEstimateRequest,
} from './routing.types';

interface GoogleRoutesResponse {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string;
  }>;
}

@Injectable()
export class GoogleRoutesService {
  private readonly endpoint =
    'https://routes.googleapis.com/directions/v2:computeRoutes';

  constructor(
    private readonly config: ConfigService,
  ) {}

  async computeRoute(
    request: RouteEstimateRequest,
  ): Promise<RouteEstimate> {
    const apiKey =
      this.config.get<string>('GOOGLE_MAPS_API_KEY');

    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Google Routes API is not configured',
      );
    }

    const travelMode =
      this.mapTransportMode(
        request.transportMode,
      );

    const controller =
      new AbortController();

    const timeout =
      setTimeout(
        () => controller.abort(),
        5000,
      );

    try {
      const response =
        await fetch(
          this.endpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type':
                'application/json',
              'X-Goog-Api-Key':
                apiKey,
              'X-Goog-FieldMask':
                'routes.distanceMeters,routes.duration',
            },
            body:
              JSON.stringify({
                origin: {
                  location: {
                    latLng: {
                      latitude:
                        request.origin.latitude,
                      longitude:
                        request.origin.longitude,
                    },
                  },
                },
                destination: {
                  location: {
                    latLng: {
                      latitude:
                        request.destination.latitude,
                      longitude:
                        request.destination.longitude,
                    },
                  },
                },
                travelMode,
                routingPreference:
                  'TRAFFIC_AWARE',
                computeAlternativeRoutes:
                  false,
                units:
                  'METRIC',
              }),
            signal:
              controller.signal,
          },
        );

      if (!response.ok) {
        const body =
          await response.text();

        throw new BadGatewayException(
          `Google Routes API request failed (${response.status}): ${body.slice(0, 300)}`,
        );
      }

      const payload =
        (await response.json()) as
          GoogleRoutesResponse;

      const route =
        payload.routes?.[0];

      if (
        !route ||
        typeof route.distanceMeters !==
          'number' ||
        typeof route.duration !==
          'string'
      ) {
        throw new BadGatewayException(
          'Google Routes API returned no usable route',
        );
      }

      const durationSeconds =
        this.parseGoogleDurationSeconds(
          route.duration,
        );

      return {
        distanceMeters:
          route.distanceMeters,
        durationSeconds,
        provider:
          'GOOGLE_ROUTES',
        travelMode,
        calculatedAt:
          new Date(),
      };
    } catch (error) {
      if (
        error instanceof
          BadGatewayException ||
        error instanceof
          ServiceUnavailableException
      ) {
        throw error;
      }

      if (
        error instanceof Error &&
        error.name ===
          'AbortError'
      ) {
        throw new ServiceUnavailableException(
          'Google Routes API timed out',
        );
      }

      throw new BadGatewayException(
        'Unable to calculate route',
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private mapTransportMode(
    mode: TransportMode,
  ): 'DRIVE' | 'TWO_WHEELER' {
    switch (mode) {
      case TransportMode.BODA:
        return 'TWO_WHEELER';

      case TransportMode.PUBLIC_TAXI:
      case TransportMode.OWN_TRANSPORT:
        return 'DRIVE';

      default: {
        const exhaustive:
          never = mode;

        throw new BadGatewayException(
          `Unsupported transport mode: ${String(exhaustive)}`,
        );
      }
    }
  }

  private parseGoogleDurationSeconds(
    duration: string,
  ) {
    const match =
      /^([0-9]+(?:\.[0-9]+)?)s$/.exec(
        duration,
      );

    if (!match) {
      throw new BadGatewayException(
        'Google Routes API returned an invalid duration',
      );
    }

    return Math.ceil(
      Number(match[1]),
    );
  }
}
