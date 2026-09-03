import { StyleSheet, Text, View } from 'react-native';

import { theme } from '@/lib/theme';

type Props = {
  latitude: number;
  longitude: number;
};

export function BookingWorkspaceMap({ latitude, longitude }: Props) {
  return (
    <View style={styles.map}>
      <View style={styles.gridA} />
      <View style={styles.gridB} />
      <View style={styles.pin}>
        <Text style={styles.pinText}>⌖</Text>
      </View>
      <Text style={styles.area}>Your booking area</Text>
      <Text style={styles.coordinates}>
        {latitude.toFixed(4)}, {longitude.toFixed(4)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#09242B',
  },
  gridA: {
    position: 'absolute',
    width: '140%',
    height: 1,
    backgroundColor: '#21606B',
    transform: [{ rotate: '24deg' }],
  },
  gridB: {
    position: 'absolute',
    width: 1,
    height: '140%',
    backgroundColor: '#21606B',
    transform: [{ rotate: '24deg' }],
  },
  pin: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderWidth: 5,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  pinText: {
    color: theme.colors.midnight,
    fontSize: 28,
    fontWeight: '900',
  },
  area: {
    marginTop: 12,
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  coordinates: {
    marginTop: 4,
    color: theme.colors.textSecondary,
    fontSize: 11,
  },
});
