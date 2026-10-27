// CARETAKE_CLIENT_WORKSPACE_REBUILD_V1
import {
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  StyleSheet,
  View,
} from 'react-native';
import MapView, {
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
} from 'react-native-maps';

import { mobileTheme as theme } from '@/design';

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

const DEFAULT_REGION = {
  latitude: 0.3476,
  longitude: 32.5825,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

const CARETAKE_MAP_STYLE = [
  {
    elementType: 'geometry',
    stylers: [{ color: '#F3F1F7' }],
  },
  {
    elementType: 'labels.text.fill',
    stylers: [{ color: '#514B5D' }],
  },
  {
    elementType: 'labels.text.stroke',
    stylers: [{ color: '#FAF9FC' }],
  },
  {
    featureType: 'poi',
    elementType: 'geometry',
    stylers: [{ color: '#EDE8F3' }],
  },
  {
    featureType: 'poi',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#655F70' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#FFFFFF' }],
  },
  {
    featureType: 'road',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#DDD7E6' }],
  },
  {
    featureType: 'road',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#514B5D' }],
  },
  {
    featureType: 'transit',
    elementType: 'geometry',
    stylers: [{ color: '#E9E3EF' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#DCE7F1' }],
  },
] as const;

export function CareBookingWorkspaceMap({
  coordinate,
  caretakerCoordinate,
  routeCoordinates = [],
  address,
  interactive = false,
  mode = 'BOOKING',
}: CareBookingWorkspaceMapProps) {
  const mapRef =
    useRef<MapView | null>(null);

  const region = useMemo(
    () =>
      coordinate
        ? {
            latitude:
              coordinate.latitude,
            longitude:
              coordinate.longitude,
            latitudeDelta: 0.018,
            longitudeDelta: 0.018,
          }
        : DEFAULT_REGION,
    [coordinate],
  );

  useEffect(() => {
    const points =
      routeCoordinates.length >= 2
        ? routeCoordinates
        : coordinate &&
            caretakerCoordinate
          ? [
              caretakerCoordinate,
              coordinate,
            ]
          : [];

    if (points.length < 2) {
      return;
    }

    const timer =
      setTimeout(() => {
        mapRef.current?.fitToCoordinates(
          points,
          {
            edgePadding: {
              top: 110,
              right: 54,
              bottom: 330,
              left: 54,
            },
            animated: true,
          },
        );
      }, 80);

    return () => {
      clearTimeout(timer);
    };
  }, [
    caretakerCoordinate,
    coordinate,
    routeCoordinates,
  ]);

  return (
    <View style={styles.root}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        initialRegion={region}
        region={
          mode === 'MATCHED'
            ? undefined
            : coordinate
              ? region
              : undefined
        }
        customMapStyle={
          CARETAKE_MAP_STYLE as any
        }
        pointerEvents={
          interactive
            ? 'auto'
            : 'none'
        }
        style={
          StyleSheet.absoluteFill
        }
        toolbarEnabled={false}
        showsCompass={interactive}
        showsMyLocationButton={false}
        showsTraffic={false}
        showsBuildings
        showsPointsOfInterests
      >
        {routeCoordinates.length >=
        2 ? (
          <Polyline
            coordinates={
              routeCoordinates
            }
            strokeColor={
              theme.colors.primary
            }
            strokeWidth={5}
            lineCap="round"
            lineJoin="round"
          />
        ) : null}

        {caretakerCoordinate ? (
          <Marker
            coordinate={
              caretakerCoordinate
            }
            pinColor={
              theme.colors.primary
            }
            title="Caretaker"
            description={
              mode === 'MATCHED'
                ? 'Matched Caretaker'
                : undefined
            }
          />
        ) : null}

        {coordinate ? (
          <Marker
            coordinate={coordinate}
            pinColor={
              theme.colors.primary
            }
            title="Care location"
            description={address}
          />
        ) : null}
      </MapView>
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
      backgroundColor:
        theme.colors.surfaceMuted,
    },
  });
