export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface NearbyTaxiNode {
  id: string;
  name: string;
  district: string | null;
  latitude: number;
  longitude: number;
  distanceMeters: number;
}

export interface TaxiRoutePath {
  routeIds: string[];
  boardingNode: NearbyTaxiNode;
  alightingNode: NearbyTaxiNode;

  transferNode: NearbyTaxiNode | null;

  transferCount: number;

  /**
   * Sequence of taxi nodes traversed.
   * Useful later for fare calculation and UI explanation.
   */
  nodeIds: string[];
}