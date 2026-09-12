import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { mobileTheme as theme } from '@/design';
import type { NearbyCaretaker } from '@/types/booking';

function clamp(value: number) {
  return Math.max(5, Math.min(95, value));
}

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
  const delta = 0.018;
  const left = userCoordinate.longitude - delta;
  const right = userCoordinate.longitude + delta;
  const bottom = userCoordinate.latitude - delta;
  const top = userCoordinate.latitude + delta;

  const src =
    `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${userCoordinate.latitude}%2C${userCoordinate.longitude}`;

  return (
    <View style={styles.wrap}>
      {React.createElement('iframe' as any, {
        src,
        title: 'Nearby Caretakers map',
        style: {
          border: 0,
          width: '100%',
          height: '310px',
          display: 'block',
        },
      })}

      <View pointerEvents="box-none" style={styles.overlay}>
        {caretakers.map(item => {
          const point = item.approximateLocation;
          if (!point) return null;

          const x =
            ((point.longitude - left) / (right - left)) * 100;
          const y =
            100 -
            ((point.latitude - bottom) / (top - bottom)) * 100;

          return (
            <Pressable
              key={item.caretakerId}
              onPress={() => onSelectCaretaker?.(item.caretakerId)}
              style={[
                styles.marker,
                {
                  left: `${clamp(x)}%`,
                  top: `${clamp(y)}%`,
                } as any,
                selectedCaretakerId === item.caretakerId &&
                  styles.markerSelected,
              ]}
            >
              <Text
                style={[
                  styles.markerText,
                  selectedCaretakerId === item.caretakerId &&
                    styles.markerTextSelected,
                ]}
              >
                {item.firstName.slice(0, 1).toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 310,
    overflow: 'hidden',
    backgroundColor: theme.colors.surfaceMuted,
  },

  overlay: {
    ...StyleSheet.absoluteFill,
  },

  marker: {
    position: 'absolute',
    width: 34,
    height: 34,
    marginLeft: -17,
    marginTop: -17,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },

  markerSelected: {
    backgroundColor: theme.colors.primary,
  },

  markerText: {
    ...theme.typography.status,
    color: theme.colors.primary,
  },

  markerTextSelected: {
    color: theme.colors.textInverse,
  },
});
