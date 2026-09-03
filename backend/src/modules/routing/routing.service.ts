import {
  BadGatewayException,
  Injectable,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { TransportMode } from '@prisma/client';

import {
  RouteEstimate,
  RouteEstimateRequest,
} from './routing.types';

@Injectable()
export class RoutingService {
  constructor(
    private readonly config: ConfigService,
  ) {}

  /**
   * MVP routing estimator.
   *
   * Matching/pricing must not depend on Google Routes or any other
   * paid routing provider. We already have CT + client coordinates,
   * so we derive a reasonable road-distance/ETA estimate locally.
   *
   * This is intentionally an ESTIMATE, not turn-by-turn navigation.
   */
  async estimateRoute(
    request: RouteEstimateRequest,
  ): Promise<RouteEstimate> {
    const straightLineDistanceMeters =
      this.haversineDistanceMeters(
        request.origin.latitude,
        request.origin.longitude,
        request.destination.latitude,
        request.destination.longitude,
      );

    const travelMode =
      this.mapTransportMode(
        request.transportMode,
      );

    /*
     * Road networks are normally longer than straight-line distance.
     * Keep these values configurable so they can be tuned without
     * changing matching code.
     *
     * Defaults are deliberately simple MVP estimates.
     */
    const roadFactor =
      request.transportMode ===
      TransportMode.BODA
        ? this.getPositiveNumber(
            'ROUTING_BODA_ROAD_FACTOR',
            1.2,
          )
        : this.getPositiveNumber(
            'ROUTING_DRIVE_ROAD_FACTOR',
            1.25,
          );

    const averageSpeedKph =
      request.transportMode ===
      TransportMode.BODA
        ? this.getPositiveNumber(
            'ROUTING_BODA_AVERAGE_SPEED_KPH',
            25,
          )
        : request.transportMode ===
            TransportMode.PUBLIC_TAXI
          ? this.getPositiveNumber(
              'ROUTING_TAXI_AVERAGE_SPEED_KPH',
              20,
            )
          : this.getPositiveNumber(
              'ROUTING_DRIVE_AVERAGE_SPEED_KPH',
              25,
            );

    /*
     * If the two points are effectively the same, return a zero-length
     * journey rather than inventing movement or calling an external API.
     */
    const sameLocationThresholdMeters =
      this.getNonNegativeNumber(
        'ROUTING_SAME_LOCATION_THRESHOLD_METERS',
        30,
      );

    const distanceMeters =
      straightLineDistanceMeters <=
      sameLocationThresholdMeters
        ? 0
        : Math.round(
            straightLineDistanceMeters *
              roadFactor,
          );

    const durationSeconds =
      distanceMeters === 0
        ? 0
        : Math.max(
            1,
            Math.ceil(
              distanceMeters /
                ((averageSpeedKph * 1000) /
                  3600),
            ),
          );

    return {
      distanceMeters,
      durationSeconds,
      provider:
        'LOCAL_COORDINATE_ESTIMATE' as RouteEstimate['provider'],
      travelMode,
      calculatedAt:
        new Date(),
    };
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

  private haversineDistanceMeters(
    latitude1: number,
    longitude1: number,
    latitude2: number,
    longitude2: number,
  ): number {
    const earthRadiusMeters =
      6_371_000;

    const toRadians = (
      degrees: number,
    ) =>
      (degrees * Math.PI) / 180;

    const latitudeDelta =
      toRadians(
        latitude2 - latitude1,
      );

    const longitudeDelta =
      toRadians(
        longitude2 - longitude1,
      );

    const lat1 =
      toRadians(latitude1);

    const lat2 =
      toRadians(latitude2);

    const a =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(
          longitudeDelta / 2,
        ) **
          2;

    const c =
      2 *
      Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a),
      );

    return earthRadiusMeters * c;
  }

  private getPositiveNumber(
    key: string,
    fallback: number,
  ): number {
    const raw =
      this.config.get<string>(key);

    if (!raw) {
      return fallback;
    }

    const parsed =
      Number(raw);

    return Number.isFinite(parsed) &&
      parsed > 0
      ? parsed
      : fallback;
  }

  private getNonNegativeNumber(
    key: string,
    fallback: number,
  ): number {
    const raw =
      this.config.get<string>(key);

    if (!raw) {
      return fallback;
    }

    const parsed =
      Number(raw);

    return Number.isFinite(parsed) &&
      parsed >= 0
      ? parsed
      : fallback;
  }
}
