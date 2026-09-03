import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../database/prisma.service';

import {
  GeoPoint,
  NearbyTaxiNode,
  TaxiRoutePath,
} from './taxi-network.types';

@Injectable()
export class TaxiNetworkService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Find active taxi nodes close to a geographic point.
   *
   * PostgreSQL currently stores latitude/longitude as Float,
   * so distance filtering is performed using Haversine.
   *
   * This can later be replaced with PostGIS without changing
   * the public service contract.
   */
  async findNearbyNodes(
    point: GeoPoint,
    radiusMeters = 3000,
    limit = 5,
  ): Promise<NearbyTaxiNode[]> {
    const nodes = await this.prisma.taxiNode.findMany({
      where: {
        active: true,
      },
      select: {
        id: true,
        name: true,
        district: true,
        latitude: true,
        longitude: true,
      },
    });

    return nodes
      .map((node) => ({
        ...node,
        distanceMeters: Math.round(
          this.haversineMeters(
            point.latitude,
            point.longitude,
            node.latitude,
            node.longitude,
          ),
        ),
      }))
      .filter((node) => node.distanceMeters <= radiusMeters)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, limit);
  }

  /**
   * Find viable taxi journeys between two geographic areas.
   *
   * Search order:
   * 1. Direct routes
   * 2. One-transfer routes
   *
   * MVP intentionally does not search 2+ transfers.
   */
  async findPaths(
    origin: GeoPoint,
    destination: GeoPoint,
    options?: {
      originRadiusMeters?: number;
      destinationRadiusMeters?: number;
      originNodeLimit?: number;
      destinationNodeLimit?: number;
      maxResults?: number;
    },
  ): Promise<TaxiRoutePath[]> {
    const originNodes = await this.findNearbyNodes(
      origin,
      options?.originRadiusMeters ?? 3000,
      options?.originNodeLimit ?? 3,
    );

    const destinationNodes = await this.findNearbyNodes(
      destination,
      options?.destinationRadiusMeters ?? 3000,
      options?.destinationNodeLimit ?? 5,
    );

    if (
      originNodes.length === 0 ||
      destinationNodes.length === 0
    ) {
      return [];
    }

    const direct = await this.findDirectPaths(
      originNodes,
      destinationNodes,
    );

    const transfers = await this.findOneTransferPaths(
      originNodes,
      destinationNodes,
    );

    return [...direct, ...transfers]
      .sort((a, b) => {
        // Nearness to the job location comes first.
        const finalDistance =
          a.alightingNode.distanceMeters -
          b.alightingNode.distanceMeters;

        if (finalDistance !== 0) {
          return finalDistance;
        }

        if (a.transferCount !== b.transferCount) {
          return a.transferCount - b.transferCount;
        }

        return (
          a.boardingNode.distanceMeters -
          b.boardingNode.distanceMeters
        );
      })
      .slice(0, options?.maxResults ?? 10);
  }

  private async findDirectPaths(
    originNodes: NearbyTaxiNode[],
    destinationNodes: NearbyTaxiNode[],
  ): Promise<TaxiRoutePath[]> {
    const results: TaxiRoutePath[] = [];

    for (const originNode of originNodes) {
      for (const destinationNode of destinationNodes) {
        if (originNode.id === destinationNode.id) {
          continue;
        }

        const routes = await this.prisma.taxiRoute.findMany({
          where: {
            active: true,

            stops: {
              some: {
                taxiNodeId: originNode.id,
              },
            },

            AND: {
              stops: {
                some: {
                  taxiNodeId: destinationNode.id,
                },
              },
            },
          },

          select: {
            id: true,

            stops: {
              where: {
                taxiNodeId: {
                  in: [
                    originNode.id,
                    destinationNode.id,
                  ],
                },
              },

              select: {
                taxiNodeId: true,
                sequence: true,
              },
            },
          },
        });

        for (const route of routes) {
          const originStop = route.stops.find(
            (stop) =>
              stop.taxiNodeId === originNode.id,
          );

          const destinationStop = route.stops.find(
            (stop) =>
              stop.taxiNodeId === destinationNode.id,
          );

          if (!originStop || !destinationStop) {
            continue;
          }

          /*
           * TaxiRouteStop.sequence defines travel direction.
           * The destination must occur after the origin.
           */
          if (
            destinationStop.sequence <=
            originStop.sequence
          ) {
            continue;
          }

          const routeStops =
            await this.prisma.taxiRouteStop.findMany({
              where: {
                routeId: route.id,

                sequence: {
                  gte: originStop.sequence,
                  lte: destinationStop.sequence,
                },
              },

              orderBy: {
                sequence: 'asc',
              },

              select: {
                taxiNodeId: true,
              },
            });

          results.push({
            routeIds: [route.id],

            boardingNode: originNode,
            alightingNode: destinationNode,

            transferNode: null,
            transferCount: 0,

            nodeIds: routeStops.map(
              (stop) => stop.taxiNodeId,
            ),
          });
        }
      }
    }

    return results;
  }

  private async findOneTransferPaths(
    originNodes: NearbyTaxiNode[],
    destinationNodes: NearbyTaxiNode[],
  ): Promise<TaxiRoutePath[]> {
    const results: TaxiRoutePath[] = [];

    for (const originNode of originNodes) {
      const firstRoutes =
        await this.prisma.taxiRoute.findMany({
          where: {
            active: true,

            stops: {
              some: {
                taxiNodeId: originNode.id,
              },
            },
          },

          select: {
            id: true,

            stops: {
              orderBy: {
                sequence: 'asc',
              },

              select: {
                taxiNodeId: true,
                sequence: true,

                taxiNode: {
                  select: {
                    id: true,
                    name: true,
                    district: true,
                    latitude: true,
                    longitude: true,
                    active: true,
                  },
                },
              },
            },
          },
        });

      for (const firstRoute of firstRoutes) {
        const originStop = firstRoute.stops.find(
          (stop) =>
            stop.taxiNodeId === originNode.id,
        );

        if (!originStop) {
          continue;
        }

        const possibleTransfers =
          firstRoute.stops.filter(
            (stop) =>
              stop.sequence > originStop.sequence &&
              stop.taxiNode.active,
          );

        for (const transferStop of possibleTransfers) {
          for (const destinationNode of destinationNodes) {
            if (
              transferStop.taxiNodeId ===
              destinationNode.id
            ) {
              continue;
            }

            const secondRoutes =
              await this.prisma.taxiRoute.findMany({
                where: {
                  active: true,

                  id: {
                    not: firstRoute.id,
                  },

                  stops: {
                    some: {
                      taxiNodeId:
                        transferStop.taxiNodeId,
                    },
                  },

                  AND: {
                    stops: {
                      some: {
                        taxiNodeId:
                          destinationNode.id,
                      },
                    },
                  },
                },

                select: {
                  id: true,

                  stops: {
                    orderBy: {
                      sequence: 'asc',
                    },

                    select: {
                      taxiNodeId: true,
                      sequence: true,
                    },
                  },
                },
              });

            for (const secondRoute of secondRoutes) {
              const secondBoarding =
                secondRoute.stops.find(
                  (stop) =>
                    stop.taxiNodeId ===
                    transferStop.taxiNodeId,
                );

              const secondDestination =
                secondRoute.stops.find(
                  (stop) =>
                    stop.taxiNodeId ===
                    destinationNode.id,
                );

              if (
                !secondBoarding ||
                !secondDestination ||
                secondDestination.sequence <=
                  secondBoarding.sequence
              ) {
                continue;
              }

              const firstLegNodes =
                firstRoute.stops
                  .filter(
                    (stop) =>
                      stop.sequence >=
                        originStop.sequence &&
                      stop.sequence <=
                        transferStop.sequence,
                  )
                  .map(
                    (stop) => stop.taxiNodeId,
                  );

              const secondLegNodes =
                secondRoute.stops
                  .filter(
                    (stop) =>
                      stop.sequence >=
                        secondBoarding.sequence &&
                      stop.sequence <=
                        secondDestination.sequence,
                  )
                  .map(
                    (stop) => stop.taxiNodeId,
                  );

              const transferNode: NearbyTaxiNode = {
                id: transferStop.taxiNode.id,
                name: transferStop.taxiNode.name,
                district:
                  transferStop.taxiNode.district,
                latitude:
                  transferStop.taxiNode.latitude,
                longitude:
                  transferStop.taxiNode.longitude,

                // This is not a distance-to-client value.
                // It is deliberately zero because transfer
                // proximity is not used for final-job ranking.
                distanceMeters: 0,
              };

              results.push({
                routeIds: [
                  firstRoute.id,
                  secondRoute.id,
                ],

                boardingNode: originNode,
                alightingNode: destinationNode,

                transferNode,
                transferCount: 1,

                nodeIds: [
                  ...firstLegNodes,
                  ...secondLegNodes.slice(1),
                ],
              });
            }
          }
        }
      }
    }

    return this.deduplicatePaths(results);
  }

  private deduplicatePaths(
    paths: TaxiRoutePath[],
  ): TaxiRoutePath[] {
    const seen = new Set<string>();

    return paths.filter((path) => {
      const key = [
        path.boardingNode.id,
        path.routeIds.join(':'),
        path.transferNode?.id ?? '',
        path.alightingNode.id,
      ].join('|');

      if (seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
  }

  private haversineMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const earthRadiusMeters = 6_371_000;

    const toRadians = (degrees: number) =>
      (degrees * Math.PI) / 180;

    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) ** 2;

    const c =
      2 *
      Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a),
      );

    return earthRadiusMeters * c;
  }
}