import { TransportMode } from '@prisma/client';

export interface RoutePoint {
  latitude: number;
  longitude: number;
}

export interface RouteEstimateRequest {
  origin: RoutePoint;
  destination: RoutePoint;
  transportMode: TransportMode;
}

export interface RouteEstimate {
  distanceMeters: number;
  durationSeconds: number;
  provider: 'GOOGLE_ROUTES';
  travelMode: 'DRIVE' | 'TWO_WHEELER';
  calculatedAt: Date;
}
