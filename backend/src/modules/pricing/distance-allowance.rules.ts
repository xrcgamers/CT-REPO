import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const DISTANCE_ALLOWANCE_MODEL = 'DISTANCE_ALLOWANCE_V1' as const;

export interface DistanceAllowanceBand {
  minDistanceKm: number;
  maxDistanceKm: number;
  clientTransportAmount: number;
  caretakeTransportSubsidy: number;
  caretakerTransportAllowance: number;
}

export interface DistanceAllowanceRules {
  model: typeof DISTANCE_ALLOWANCE_MODEL;
  maxMatchingDistanceKm: 15;
  caretakerOfferTimeoutSeconds: 60;
  clientSearchCycleSeconds: 300;
  bands: DistanceAllowanceBand[];
}

const EXPECTED_BOUNDS = [
  [0, 3],
  [3, 6],
  [6, 10],
  [10, 15],
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function wholeMoney(value: unknown, label: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new BadRequestException(`${label} must be a non-negative whole UGX amount`);
  }
  return Number(value);
}

function finiteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BadRequestException(`${label} must be a finite number`);
  }
  return value;
}

export function parseDistanceAllowanceRules(
  value: Prisma.JsonValue | Prisma.InputJsonValue | null | undefined,
): DistanceAllowanceRules {
  if (!isRecord(value)) {
    throw new BadRequestException({
      code: 'INVALID_DISTANCE_PRICING_MODEL',
      message: 'MVP1 transport pricing must use the Caretake distance allowance model.',
    });
  }

  const rules: Record<string, unknown> = value;

  if (rules.model !== DISTANCE_ALLOWANCE_MODEL) {
    throw new BadRequestException({
      code: 'INVALID_DISTANCE_PRICING_MODEL',
      message: 'MVP1 transport pricing must use the Caretake distance allowance model.',
    });
  }

  if (rules.maxMatchingDistanceKm !== 15) {
    throw new BadRequestException({ code: 'INVALID_MAX_MATCHING_DISTANCE', message: 'Maximum MVP1 matching distance must be 15 km.' });
  }

  if (rules.caretakerOfferTimeoutSeconds !== 60) {
    throw new BadRequestException({ code: 'INVALID_CARETAKER_OFFER_TIMEOUT', message: 'Caretaker offer timeout must be 60 seconds.' });
  }

  if (rules.clientSearchCycleSeconds !== 300) {
    throw new BadRequestException({ code: 'INVALID_CLIENT_MATCHING_CYCLE', message: 'Client matching cycle must be 300 seconds.' });
  }

  if (!Array.isArray(rules.bands) || rules.bands.length !== 4) {
    throw new BadRequestException({
      code: 'INVALID_DISTANCE_BANDS',
      message: 'Configure exactly four distance bands: 0–3 km, more than 3–6 km, more than 6–10 km, and more than 10–15 km.',
    });
  }

  const bands = rules.bands.map((raw, index): DistanceAllowanceBand => {
    if (!isRecord(raw)) {
      throw new BadRequestException(`Distance band ${index + 1} is invalid`);
    }

    const minDistanceKm = finiteNumber(raw.minDistanceKm, 'Minimum distance');
    const maxDistanceKm = finiteNumber(raw.maxDistanceKm, 'Maximum distance');
    const [expectedMin, expectedMax] = EXPECTED_BOUNDS[index];

    if (minDistanceKm !== expectedMin || maxDistanceKm !== expectedMax) {
      throw new BadRequestException(
        `Distance band ${index + 1} must be ${expectedMin}–${expectedMax} km`,
      );
    }

    const clientTransportAmount = wholeMoney(
      raw.clientTransportAmount,
      'Client transport amount',
    );
    const caretakeTransportSubsidy = wholeMoney(
      raw.caretakeTransportSubsidy,
      'Caretake transport subsidy',
    );
    const caretakerTransportAllowance = wholeMoney(
      raw.caretakerTransportAllowance,
      'Caretaker transport allowance',
    );

    if (index === 0) {
      if (
        clientTransportAmount !== 0 ||
        caretakeTransportSubsidy !== 2000 ||
        caretakerTransportAllowance !== 2000
      ) {
        throw new BadRequestException({
          code: 'INVALID_ZERO_TO_THREE_KM_RULE',
          message: 'For 0–3 km, the client pays UGX 0 transport and Caretake funds the caretaker UGX 2,000 allowance.',
        });
      }
    } else {
      if (
        caretakeTransportSubsidy !== 0 ||
        caretakerTransportAllowance !== clientTransportAmount
      ) {
        throw new BadRequestException({
          code: 'INVALID_DISTANCE_ALLOWANCE_AMOUNT',
          message: 'Above 3 km, Caretake subsidy must be UGX 0 and the caretaker allowance must equal the client transport amount.',
        });
      }
    }

    return {
      minDistanceKm,
      maxDistanceKm,
      clientTransportAmount,
      caretakeTransportSubsidy,
      caretakerTransportAllowance,
    };
  });

  return {
    model: DISTANCE_ALLOWANCE_MODEL,
    maxMatchingDistanceKm: 15,
    caretakerOfferTimeoutSeconds: 60,
    clientSearchCycleSeconds: 300,
    bands,
  };
}
