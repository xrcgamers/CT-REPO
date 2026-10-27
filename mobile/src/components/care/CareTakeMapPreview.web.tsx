import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { mobileTheme as theme } from '@/design';

export function CareTakeMapPreview({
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
    <View style={[styles.shell, { minHeight: height }]}>
      <View style={styles.mapSurface}>
        <View style={styles.roadHorizontal} />
        <View style={styles.roadVertical} />
        <View style={styles.placeMarker}>
          <View style={styles.markerDot} />
        </View>
      </View>

      <View style={styles.badge}>
        <View style={styles.dot} />
        <View style={styles.copy}>
          <Text style={styles.badgeTitle} numberOfLines={1}>
            {label ?? 'Care location'}
          </Text>
          <Text style={styles.badgeAddress} numberOfLines={2}>
            {address ?? 'Choose a place to see it here.'}
          </Text>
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
    backgroundColor: '#F4F4F6',
    marginBottom: theme.spacing.md,
    justifyContent: 'flex-end',
  },
  mapSurface: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#F4F4F6',
  },
  roadHorizontal: {
    position: 'absolute',
    left: '-10%',
    right: '-10%',
    top: '43%',
    height: 22,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#D9D9DF',
    transform: [{ rotate: '-8deg' }],
  },
  roadVertical: {
    position: 'absolute',
    top: '-10%',
    bottom: '-10%',
    left: '60%',
    width: 18,
    backgroundColor: '#FFFFFF',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#D9D9DF',
    transform: [{ rotate: '14deg' }],
  },
  placeMarker: {
    position: 'absolute',
    left: '50%',
    top: '38%',
    width: 34,
    height: 34,
    marginLeft: -17,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  markerDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: theme.colors.primary,
  },
  badge: {
    margin: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: theme.radius.lg,
    backgroundColor: 'rgba(255,255,255,0.97)',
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
