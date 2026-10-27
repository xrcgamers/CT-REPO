// CARETAKE_CLIENT_WORKSPACE_REBUILD_V1
import React from 'react';
import {
  StyleSheet,
  View,
} from 'react-native';

export type CareBookingCoordinate = {
  latitude: number;
  longitude: number;
};

export type CareBookingMapMode =
  | 'LOCATION'
  | 'BOOKING'
  | 'MATCHING'
  | 'MATCHED';

export type CareBookingWorkspaceMapProps = {
  coordinate?: CareBookingCoordinate | null;
  caretakerCoordinate?: CareBookingCoordinate | null;
  routeCoordinates?: CareBookingCoordinate[];
  address?: string;
  interactive?: boolean;
  mode?: CareBookingMapMode;
};

function point(
  value: CareBookingCoordinate,
) {
  return `${value.latitude},${value.longitude}`;
}

export function CareBookingWorkspaceMap({
  coordinate,
  caretakerCoordinate,
  address,
  interactive = false,
  mode = 'BOOKING',
}: CareBookingWorkspaceMapProps) {
  const hasMatchedRoute =
    mode === 'MATCHED' &&
    coordinate &&
    caretakerCoordinate;

  const src = hasMatchedRoute
    ? `https://maps.google.com/maps?saddr=${encodeURIComponent(
        point(caretakerCoordinate),
      )}&daddr=${encodeURIComponent(
        point(coordinate),
      )}&output=embed`
    : `https://maps.google.com/maps?q=${encodeURIComponent(
        coordinate
          ? point(coordinate)
          : address?.trim() ||
              'Kampala, Uganda',
      )}&z=${coordinate ? 16 : 12}&output=embed`;

  return (
    <View style={styles.root}>
      {React.createElement(
        'iframe',
        {
          title:
            address?.trim() ||
            'CareTake booking map',
          src,
          loading: 'lazy',
          referrerPolicy:
            'no-referrer-when-downgrade',
          style: {
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            border: 0,
            filter:
              'saturate(0.78) contrast(0.96)',
            pointerEvents:
              interactive
                ? 'auto'
                : 'none',
          },
        },
      )}
    </View>
  );
}

const styles =
  StyleSheet.create({
    root: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: 'hidden',
      backgroundColor: '#EEEAF3',
    },
  });
