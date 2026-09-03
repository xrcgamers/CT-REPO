import { Injectable } from '@nestjs/common';
import { TransportPreference } from '@prisma/client';

import { PlannedTransportJourney } from './transport-journey.types';

export interface ScoredTransportJourney {
  journey: PlannedTransportJourney;
  score: number;
}

@Injectable()
export class TransportJourneyScoringService {
  scoreJourneys(
    journeys: PlannedTransportJourney[],
    preference: TransportPreference,
  ): ScoredTransportJourney[] {
    if (journeys.length === 0) {
      return [];
    }

    const maxDuration = Math.max(
      ...journeys.map(
        (journey) => journey.totalDurationSeconds,
      ),
      1,
    );

    const maxAmount = Math.max(
      ...journeys.map(
        (journey) => journey.totalTransportAmount,
      ),
      1,
    );

    const maxFinalDistance = Math.max(
      ...journeys.map(
        (journey) => journey.finalLegDistanceMeters,
      ),
      1,
    );

    const maxTransfers = Math.max(
      ...journeys.map(
        (journey) => journey.transferCount,
      ),
      1,
    );

    return journeys
      .map((journey) => {
        const etaScore =
          this.inverseNormalize(
            journey.totalDurationSeconds,
            maxDuration,
          );

        const costScore =
          this.inverseNormalize(
            journey.totalTransportAmount,
            maxAmount,
          );

        const proximityScore =
          this.inverseNormalize(
            journey.finalLegDistanceMeters,
            maxFinalDistance,
          );

        const transferScore =
          this.inverseNormalize(
            journey.transferCount,
            maxTransfers,
          );

        const score = this.calculateWeightedScore(
          preference,
          {
            etaScore,
            costScore,
            proximityScore,
            transferScore,
          },
        );

        return {
          journey,
          score: Number(score.toFixed(6)),
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }

        if (
          a.journey.finalLegDistanceMeters !==
          b.journey.finalLegDistanceMeters
        ) {
          return (
            a.journey.finalLegDistanceMeters -
            b.journey.finalLegDistanceMeters
          );
        }

        if (
          a.journey.totalDurationSeconds !==
          b.journey.totalDurationSeconds
        ) {
          return (
            a.journey.totalDurationSeconds -
            b.journey.totalDurationSeconds
          );
        }

        return (
          a.journey.totalTransportAmount -
          b.journey.totalTransportAmount
        );
      });
  }

  selectBestJourney(
    journeys: PlannedTransportJourney[],
    preference: TransportPreference,
  ): ScoredTransportJourney | null {
    return (
      this.scoreJourneys(
        journeys,
        preference,
      )[0] ?? null
    );
  }

  private calculateWeightedScore(
    preference: TransportPreference,
    scores: {
      etaScore: number;
      costScore: number;
      proximityScore: number;
      transferScore: number;
    },
  ): number {
    switch (preference) {
      case TransportPreference.LOWEST_COST:
        return (
          scores.costScore * 0.55 +
          scores.proximityScore * 0.25 +
          scores.etaScore * 0.15 +
          scores.transferScore * 0.05
        );

      case TransportPreference.FASTEST_ARRIVAL:
        return (
          scores.etaScore * 0.6 +
          scores.proximityScore * 0.25 +
          scores.costScore * 0.1 +
          scores.transferScore * 0.05
        );

      case TransportPreference.BEST_AVAILABLE:
      default:
        return (
          scores.proximityScore * 0.4 +
          scores.etaScore * 0.3 +
          scores.costScore * 0.2 +
          scores.transferScore * 0.1
        );
    }
  }

  /**
   * Lower raw values are better.
   * Returns score in range 0..1.
   */
  private inverseNormalize(
    value: number,
    maximum: number,
  ): number {
    if (maximum <= 0) {
      return 1;
    }

    return Math.max(
      0,
      Math.min(
        1,
        1 - value / maximum,
      ),
    );
  }
}