import {
  StyleSheet,
  View,
} from 'react-native';
import MapView, {
  Marker,
  PROVIDER_GOOGLE,
} from 'react-native-maps';

import {
  mobileTheme as theme,
} from '@/design';

import type {
  JobLocationMapProps,
} from './JobLocationMap.types';

export function JobLocationMap({
  coordinate,
  onCoordinateChange,
}: JobLocationMapProps) {
  return (
    <View style={styles.shell}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        region={{
          latitude: coordinate.latitude,
          longitude: coordinate.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        }}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass
        toolbarEnabled={false}
        onPress={event =>
          onCoordinateChange(
            event.nativeEvent.coordinate,
          )
        }
      >
        <Marker
          coordinate={coordinate}
          draggable
          onDragEnd={event =>
            onCoordinateChange(
              event.nativeEvent.coordinate,
            )
          }
          title="Care location"
          description="Drag to fine-tune the job location"
        />
      </MapView>
    </View>
  );
}

const styles =
  StyleSheet.create({
    shell: {
      height: 300,
      borderRadius: 24,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    map: {
      flex: 1,
    },
  });
