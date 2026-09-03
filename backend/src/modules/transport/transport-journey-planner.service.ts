import { Injectable, Logger } from '@nestjs/common';

import {
  TransportLegMode,
  TransportMode,
} from '@prisma/client';

import { TransportPricingService } from '../pricing/transport-pricing.service';
import { RoutingService } from '../routing/routing.service';
import { TaxiNetworkService } from './taxi-network.service';

import {
  JourneyPlanningResult,
  PlanTransportJourneyInput,
  PlannedTransportJourney,
  PlannedTransportLeg,
  TransportJourneyPoint,
} from './transport-journey.types';

@Injectable()
export class TransportJourneyPlannerService {
  private readonly logger = new Logger(
    TransportJourneyPlannerService.name,
  );

  private readonly walkPreferredMaxMeters = 750;
  private readonly walkAbsoluteMaxMeters = 1500;
  private readonly taxiFinalSearchMaxMeters = 3000;

  constructor(
    private readonly routingService: RoutingService,
    private readonly pricingService: TransportPricingService,
    private readonly taxiNetworkService: TaxiNetworkService,
  ) {}

  /**
   * Generate transport alternatives independently.
   *
   * Failure of one route/mode is an ordinary candidate failure and
   * must not terminate the matching process.
   */
  async planJourneys(
    input: PlanTransportJourneyInput,
  ): Promise<JourneyPlanningResult[]> {
    const results: JourneyPlanningResult[] = [];

    if (input.availableModes.includes(TransportMode.BODA)) {
      results.push(
        await this.tryDirectJourney(
          input,
          TransportMode.BODA,
          TransportLegMode.BODA,
        ),
      );
    }

    if (
      input.availableModes.includes(
        TransportMode.OWN_TRANSPORT,
      )
    ) {
      results.push(
        await this.tryDirectJourney(
          input,
          TransportMode.OWN_TRANSPORT,
          TransportLegMode.OWN_TRANSPORT,
        ),
      );
    }

    if (
      input.availableModes.includes(
        TransportMode.PUBLIC_TAXI,
      )
    ) {
      results.push(
        ...(await this.tryPublicTaxiJourneys(input)),
      );
    }

    return results;
  }

  async findViableJourneys(
    input: PlanTransportJourneyInput,
  ): Promise<PlannedTransportJourney[]> {
    const results = await this.planJourneys(input);

    return results
      .filter(
        (
          result,
        ): result is {
          viable: true;
          journey: PlannedTransportJourney;
        } => result.viable,
      )
      .map((result) => result.journey);
  }

  private async tryDirectJourney(
    input: PlanTransportJourneyInput,
    transportMode: TransportMode,
    legMode: TransportLegMode,
  ): Promise<JourneyPlanningResult> {
    try {
      const route =
        await this.routingService.estimateRoute({
          origin: input.caretakerLocation,
          destination: input.clientLocation,
          transportMode,
        });

      const quote =
        await this.pricingService.calculate({
          transportMode,
          routeDistanceMeters: route.distanceMeters,
          estimatedTravelSeconds: route.durationSeconds,
        });

      const leg: PlannedTransportLeg = {
        sequence: 1,
        mode: legMode,

        origin: input.caretakerLocation,
        destination: input.clientLocation,

        distanceMeters: route.distanceMeters,
        durationSeconds: route.durationSeconds,
        amount: quote.transportAmount,

        routeProvider: route.provider,

        calculationDetails: {
          calculation: 'DIRECT',
          pricingPolicyId: quote.pricingPolicyId,
          pricingPolicyVersion: quote.policyVersion,
          travelMode: route.travelMode,
        },
      };

      return {
        viable: true,
        journey: this.buildJourney(
          input.availableModes,
          [leg],
          0,
        ),
      };
    } catch (error) {
      this.logRejectedJourney(
        `${transportMode}_DIRECT`,
        error,
      );

      return {
        viable: false,
        reason: `${transportMode} direct journey unavailable`,
      };
    }
  }

  private async tryPublicTaxiJourneys(
    input: PlanTransportJourneyInput,
  ): Promise<JourneyPlanningResult[]> {
    try {
      const paths =
        await this.taxiNetworkService.findPaths(
          input.caretakerLocation,
          input.clientLocation,
        );

      if (paths.length === 0) {
        return [
          {
            viable: false,
            reason: 'No viable public taxi path found',
          },
        ];
      }

      const results: JourneyPlanningResult[] = [];

      for (const path of paths) {
        try {
          const legs: PlannedTransportLeg[] = [];
          let sequence = 1;

          const boardingPoint: TransportJourneyPoint = {
            latitude: path.boardingNode.latitude,
            longitude: path.boardingNode.longitude,
          };

          if (path.boardingNode.distanceMeters > 0) {
            const connector =
              await this.buildConnectorLeg(
                sequence,
                input.caretakerLocation,
                boardingPoint,
                path.boardingNode.distanceMeters,
                input.availableModes,
                path.boardingNode.id,
                'TO_TAXI',
              );

            if (!connector) {
              results.push({
                viable: false,
                reason:
                  'Caretaker cannot reasonably reach taxi boarding point',
              });

              continue;
            }

            legs.push(connector);
            sequence++;
          }

          if (path.transferCount === 0) {
            legs.push(
              await this.buildTaxiLeg(
                sequence++,
                boardingPoint,
                {
                  latitude:
                    path.alightingNode.latitude,
                  longitude:
                    path.alightingNode.longitude,
                },
                path.boardingNode.id,
                path.alightingNode.id,
                path.boardingNode.name,
                path.alightingNode.name,
              ),
            );
          } else if (path.transferNode) {
            const transferPoint: TransportJourneyPoint = {
              latitude: path.transferNode.latitude,
              longitude: path.transferNode.longitude,
            };

            legs.push(
              await this.buildTaxiLeg(
                sequence++,
                boardingPoint,
                transferPoint,
                path.boardingNode.id,
                path.transferNode.id,
                path.boardingNode.name,
                path.transferNode.name,
              ),
            );

            legs.push(
              await this.buildTaxiLeg(
                sequence++,
                transferPoint,
                {
                  latitude:
                    path.alightingNode.latitude,
                  longitude:
                    path.alightingNode.longitude,
                },
                path.transferNode.id,
                path.alightingNode.id,
                path.transferNode.name,
                path.alightingNode.name,
              ),
            );
          } else {
            results.push({
              viable: false,
              reason:
                'Taxi transfer path is incomplete',
            });

            continue;
          }

          const finalDistance =
            path.alightingNode.distanceMeters;

          if (
            finalDistance >
            this.taxiFinalSearchMaxMeters
          ) {
            results.push({
              viable: false,
              reason:
                'Taxi alighting point is too far from client area',
            });

            continue;
          }

          if (finalDistance > 0) {
            const alightingPoint: TransportJourneyPoint = {
              latitude:
                path.alightingNode.latitude,
              longitude:
                path.alightingNode.longitude,
            };

            const connector =
              await this.buildConnectorLeg(
                sequence,
                alightingPoint,
                input.clientLocation,
                finalDistance,
                input.availableModes,
                path.alightingNode.id,
                'FROM_TAXI',
              );

            if (!connector) {
              results.push({
                viable: false,
                reason:
                  'Client area cannot reasonably be reached from taxi alighting point',
              });

              continue;
            }

            legs.push(connector);
            sequence++;
          }

          results.push({
            viable: true,
            journey: this.buildJourney(
              input.availableModes,
              legs,
              path.transferCount,
            ),
          });
        } catch (error) {
          this.logRejectedJourney(
            'PUBLIC_TAXI_PATH',
            error,
          );

          results.push({
            viable: false,
            reason:
              'Public taxi path could not be routed or priced',
          });
        }
      }

      return results;
    } catch (error) {
      this.logRejectedJourney(
        'PUBLIC_TAXI_SEARCH',
        error,
      );

      return [
        {
          viable: false,
          reason: 'Public taxi network unavailable',
        },
      ];
    }
  }

  private async buildConnectorLeg(
    sequence: number,
    origin: TransportJourneyPoint,
    destination: TransportJourneyPoint,
    distanceMeters: number,
    availableModes: TransportMode[],
    taxiNodeId: string,
    direction: 'TO_TAXI' | 'FROM_TAXI',
  ): Promise<PlannedTransportLeg | null> {
    if (distanceMeters <= this.walkPreferredMaxMeters) {
      return this.buildWalkingConnector(
        sequence,
        origin,
        destination,
        distanceMeters,
        taxiNodeId,
        direction,
        'WALKING_ESTIMATE',
      );
    }

    if (availableModes.includes(TransportMode.BODA)) {
      try {
        const route =
          await this.routingService.estimateRoute({
            origin,
            destination,
            transportMode: TransportMode.BODA,
          });

        const quote =
          await this.pricingService.calculate({
            transportMode: TransportMode.BODA,
            routeDistanceMeters: route.distanceMeters,
            estimatedTravelSeconds:
              route.durationSeconds,
          });

        return {
          sequence,
          mode: TransportLegMode.BODA,
          origin,
          destination,

          ...(direction === 'TO_TAXI'
            ? {
                destinationTaxiNodeId:
                  taxiNodeId,
              }
            : {
                originTaxiNodeId:
                  taxiNodeId,
              }),

          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
          amount: quote.transportAmount,
          routeProvider: route.provider,

          calculationDetails: {
            calculation: 'BODA_CONNECTOR',
            pricingPolicyId:
              quote.pricingPolicyId,
            pricingPolicyVersion:
              quote.policyVersion,
            travelMode: route.travelMode,
          },
        };
      } catch (error) {
        /*
         * Boda connector failure is not fatal.
         * Reasonable walking remains a fallback.
         */
        this.logRejectedJourney(
          'BODA_CONNECTOR',
          error,
        );
      }
    }

    if (
      distanceMeters <=
      this.walkAbsoluteMaxMeters
    ) {
      return this.buildWalkingConnector(
        sequence,
        origin,
        destination,
        distanceMeters,
        taxiNodeId,
        direction,
        'WALKING_FALLBACK',
      );
    }

    return null;
  }

  private buildWalkingConnector(
    sequence: number,
    origin: TransportJourneyPoint,
    destination: TransportJourneyPoint,
    distanceMeters: number,
    taxiNodeId: string,
    direction: 'TO_TAXI' | 'FROM_TAXI',
    calculation:
      | 'WALKING_ESTIMATE'
      | 'WALKING_FALLBACK',
  ): PlannedTransportLeg {
    return {
      sequence,
      mode: TransportLegMode.WALK,
      origin,
      destination,

      ...(direction === 'TO_TAXI'
        ? {
            destinationTaxiNodeId:
              taxiNodeId,
          }
        : {
            originTaxiNodeId:
              taxiNodeId,
          }),

      distanceMeters,
      durationSeconds:
        this.estimateWalkingSeconds(
          distanceMeters,
        ),
      amount: 0,

      calculationDetails: {
        calculation,
      },
    };
  }

  private async buildTaxiLeg(
    sequence: number,
    origin: TransportJourneyPoint,
    destination: TransportJourneyPoint,
    originTaxiNodeId: string,
    destinationTaxiNodeId: string,
    originStage: string,
    destinationStage: string,
  ): Promise<PlannedTransportLeg> {
    /*
     * Google Routes does not expose a PUBLIC_TAXI travel mode.
     * DRIVE is used only to estimate road distance and ETA.
     * The financial mode remains PUBLIC_TAXI.
     */
    const route =
      await this.routingService.estimateRoute({
        origin,
        destination,
        transportMode: TransportMode.OWN_TRANSPORT,
      });

    const quote =
      await this.pricingService.calculate({
        transportMode: TransportMode.PUBLIC_TAXI,
        routeDistanceMeters: route.distanceMeters,
        estimatedTravelSeconds:
          route.durationSeconds,
        originStage,
        destinationStage,
      });

    return {
      sequence,
      mode: TransportLegMode.PUBLIC_TAXI,
      origin,
      destination,

      originTaxiNodeId,
      destinationTaxiNodeId,

      distanceMeters: route.distanceMeters,
      durationSeconds: route.durationSeconds,
      amount: quote.transportAmount,
      routeProvider: route.provider,

      calculationDetails: {
        calculation: 'PUBLIC_TAXI_LEG',
        pricingPolicyId:
          quote.pricingPolicyId,
        pricingPolicyVersion:
          quote.policyVersion,
        originStage,
        destinationStage,
        travelMode: route.travelMode,
      },
    };
  }

  private buildJourney(
    availableModes: TransportMode[],
    legs: PlannedTransportLeg[],
    transferCount: number,
  ): PlannedTransportJourney {
    return {
      availableModes,
      legs,

      totalDistanceMeters: legs.reduce(
        (sum, leg) =>
          sum + leg.distanceMeters,
        0,
      ),

      totalDurationSeconds: legs.reduce(
        (sum, leg) =>
          sum + leg.durationSeconds,
        0,
      ),

      totalTransportAmount: legs.reduce(
        (sum, leg) => sum + leg.amount,
        0,
      ),

      finalLegDistanceMeters:
        legs.at(-1)?.distanceMeters ?? 0,

      transferCount,
    };
  }

  private estimateWalkingSeconds(
    distanceMeters: number,
  ): number {
    // 1.25 m/s ~= 4.5 km/h.
    return Math.max(
      0,
      Math.round(distanceMeters / 1.25),
    );
  }

  private logRejectedJourney(
    journeyType: string,
    error: unknown,
  ): void {
    const message =
      error instanceof Error
        ? error.message
        : String(error);

    /*
     * Expected transport failures stay inside the planner.
     * Matching can continue with other journeys/caretakers.
     */
    this.logger.warn(
      `Rejected transport journey ${journeyType}: ${message}`,
    );
  }
}
