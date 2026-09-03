import type { ReactElement } from 'react';

export type ServiceLocationMapProps = {
  latitude: number;
  longitude: number;
  onChange(
    latitude: number,
    longitude: number,
  ): void;
};

export function ServiceLocationMap(
  props: ServiceLocationMapProps,
): ReactElement;