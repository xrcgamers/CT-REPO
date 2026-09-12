import MapView, { Marker } from 'react-native-maps';
import { StyleSheet } from 'react-native';

import type { NearbyCaretaker } from '@/types/booking';

export function NearbyCaretakersMap({
  userCoordinate,
  caretakers,
  selectedCaretakerId,
  onSelectCaretaker,
}: {
  userCoordinate: { latitude: number; longitude: number };
  caretakers: NearbyCaretaker[];
  selectedCaretakerId?: string;
  onSelectCaretaker?: (caretakerId: string) => void;
}) {
  return (
    <MapView
      style={styles.map}
      initialRegion={{
        ...userCoordinate,
        latitudeDelta: 0.035,
        longitudeDelta: 0.035,
      }}
      showsUserLocation
      showsMyLocationButton
    >
      {caretakers.map(item => {
        if (!item.approximateLocation) return null;

        return (
          <Marker
            key={item.caretakerId}
            coordinate={item.approximateLocation}
            title={item.firstName}
            description={item.distanceLabel}
            pinColor={
              selectedCaretakerId === item.caretakerId
                ? '#5D45D8'
                : undefined
            }
            onPress={() => onSelectCaretaker?.(item.caretakerId)}
          />
        );
      })}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: {
    height: 310,
    width: '100%',
  },
});
