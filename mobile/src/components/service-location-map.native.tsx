import MapView, { Marker } from 'react-native-maps';
import { StyleSheet, View } from 'react-native';

type Props = {
  latitude: number;
  longitude: number;
  onChange(latitude: number, longitude: number): void;
};

export function ServiceLocationMap({
  latitude,
  longitude,
  onChange,
}: Props) {
  return (
    <View style={styles.wrap}>
      <MapView
        style={styles.map}
        region={{
          latitude,
          longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        }}
        showsUserLocation
        showsMyLocationButton
      >
        <Marker
          coordinate={{ latitude, longitude }}
          draggable
          onDragEnd={(event) => {
            const coordinate = event.nativeEvent.coordinate;
            onChange(coordinate.latitude, coordinate.longitude);
          }}
        />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 240,
    overflow: 'hidden',
    borderRadius: 18,
  },
  map: {
    flex: 1,
  },
});
