import MapView, { Marker } from 'react-native-maps';
import { StyleSheet } from 'react-native';

type Props = {
  latitude: number;
  longitude: number;
};

export function BookingWorkspaceMap({ latitude, longitude }: Props) {
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude,
        longitude,
        latitudeDelta: 0.06,
        longitudeDelta: 0.06,
      }}
      showsUserLocation
      showsMyLocationButton={false}
    >
      <Marker coordinate={{ latitude, longitude }} title="Your area" />
    </MapView>
  );
}
