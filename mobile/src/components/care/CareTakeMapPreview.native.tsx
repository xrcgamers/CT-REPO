import {
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, {
  Marker,
  PROVIDER_GOOGLE,
} from 'react-native-maps';

import { mobileTheme as theme } from '@/design';

const CARETAKE_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#F4F4F6' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#25252A' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#D6D6DC' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#EEEEF2' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#5D5D66' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#E7E8E5' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#D9D9DF' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#ECECF0' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#E9E9ED' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#E9EDF4' }] },
];

export function CareTakeMapPreview({
  coordinate,
  label,
  address,
  height = 220,
}: {
  coordinate: { latitude: number; longitude: number };
  label?: string;
  address?: string;
  height?: number;
}) {
  return (
    <View style={styles.shell}>
      <MapView
        provider={PROVIDER_GOOGLE}
        pointerEvents="none"
        customMapStyle={CARETAKE_MAP_STYLE}
        region={{
          latitude: coordinate.latitude,
          longitude: coordinate.longitude,
          latitudeDelta: 0.025,
          longitudeDelta: 0.025,
        }}
        style={[styles.map, { height }]}
        toolbarEnabled={false}
        showsCompass={false}
        showsMyLocationButton={false}
        showsTraffic={false}
        showsBuildings
        showsPointsOfInterests
      >
        <Marker
          coordinate={coordinate}
          pinColor={theme.colors.primary}
          title={label ?? 'Care location'}
          description={address}
        />
      </MapView>

      <View style={styles.badge}>
        <View style={styles.dot} />
        <View style={styles.copy}>
          <Text style={styles.badgeTitle} numberOfLines={1}>
            {label ?? 'Care location'}
          </Text>
          {address ? (
            <Text style={styles.badgeAddress} numberOfLines={2}>
              {address}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    overflow: 'hidden',
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    marginBottom: theme.spacing.md,
  },
  map: { width: '100%' },
  badge: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: theme.radius.lg,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.colors.primary,
  },
  copy: { flex: 1 },
  badgeTitle: {
    ...theme.typography.label,
    color: theme.colors.text,
  },
  badgeAddress: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
});
