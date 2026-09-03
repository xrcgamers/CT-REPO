import {
  TransportLegMode,
  TransportMode,
} from '@prisma/client';

export interface TransportJourneyPoint {
  latitude: number;
  longitude: number;
}

export interface PlannedTransportLeg {
  sequence: number;
  mode: TransportLegMode;

  origin: TransportJourneyPoint;
  destination: TransportJourneyPoint;

  originTaxiNodeId?: string;
  destinationTaxiNodeId?: string;

  distanceMeters: number;
  durationSeconds: number;
  amount: number;

  routeProvider?: string;

  calculationDetails?: Record<string, unknown>;
}

export interface PlannedTransportJourney {
  availableModes: TransportMode[];

  legs: PlannedTransportLeg[];

  totalDistanceMeters: number;
  totalDurationSeconds: number;
  totalTransportAmount: number;

  finalLegDistanceMeters: number;

  transferCount: number;
}

export interface PlanTransportJourneyInput {
  caretakerLocation: TransportJourneyPoint;
  clientLocation: TransportJourneyPoint;

  availableModes: TransportMode[];
}

export interface JourneyPlanningFailure {
  viable: false;
  reason: string;
}

export interface JourneyPlanningSuccess {
  viable: true;
  journey: PlannedTransportJourney;
}

export type JourneyPlanningResult =
  | JourneyPlanningSuccess
  | JourneyPlanningFailure;