import type { ReactElement } from 'react';
export interface ClientLocationMapProps {
  coordinate: { latitude: number; longitude: number };
  onCoordinateChange: (coordinate: { latitude: number; longitude: number }) => void;
}
export declare function ClientLocationMap(props: ClientLocationMapProps): ReactElement;
