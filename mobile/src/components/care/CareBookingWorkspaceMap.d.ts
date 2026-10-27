// CARETAKE_CLIENT_WORKSPACE_REBUILD_V1
export type CareBookingCoordinate = {
  latitude: number;
  longitude: number;
};

export type CareBookingMapMode =
  | 'LOCATION'
  | 'BOOKING'
  | 'MATCHING'
  | 'MATCHED';

export declare function CareBookingWorkspaceMap(props: {
  coordinate?: CareBookingCoordinate | null;
  caretakerCoordinate?: CareBookingCoordinate | null;
  routeCoordinates?: CareBookingCoordinate[];
  address?: string;
  interactive?: boolean;
  mode?: CareBookingMapMode;
}): import('react').ReactElement;
