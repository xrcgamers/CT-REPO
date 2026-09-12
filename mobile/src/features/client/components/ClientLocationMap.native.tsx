import MapView, { Marker, type MapPressEvent, type MarkerDragStartEndEvent } from 'react-native-maps';
import { StyleSheet } from 'react-native';

export interface ClientLocationMapProps {
  coordinate: { latitude: number; longitude: number };
  onCoordinateChange: (coordinate: { latitude: number; longitude: number }) => void;
}

export function ClientLocationMap({ coordinate, onCoordinateChange }: ClientLocationMapProps) {
  const region = { ...coordinate, latitudeDelta: 0.012, longitudeDelta: 0.012 };
  return (
    <MapView
      style={styles.map}
      region={region}
      onPress={(event: MapPressEvent) => onCoordinateChange(event.nativeEvent.coordinate)}
    >
      <Marker
        coordinate={coordinate}
        draggable
        onDragEnd={(event: MarkerDragStartEndEvent) => onCoordinateChange(event.nativeEvent.coordinate)}
      />
    </MapView>
  );
}
const styles = StyleSheet.create({ map: { height: 230, marginTop: 12, borderRadius: 16, overflow: 'hidden' } });
