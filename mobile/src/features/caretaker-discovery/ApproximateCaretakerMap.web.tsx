import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useMemo,
  useState,
} from 'react';

import {
  mobileTheme as theme,
} from '@/design';
import type {
  NearbyCaretaker,
} from '@/types/booking';
import type {
  ApproximateCaretakerMapProps,
} from './ApproximateCaretakerMap.types';

const TILE_SIZE = 256;
const ZOOM = 14;

function lonToWorldX(
  longitude: number,
  zoom: number,
) {
  const scale =
    TILE_SIZE * 2 ** zoom;

  return (
    ((longitude + 180) / 360) *
    scale
  );
}

function latToWorldY(
  latitude: number,
  zoom: number,
) {
  const clamped =
    Math.max(
      -85.05112878,
      Math.min(
        85.05112878,
        latitude,
      ),
    );

  const radians =
    (clamped * Math.PI) / 180;

  const scale =
    TILE_SIZE * 2 ** zoom;

  return (
    (0.5 -
      Math.log(
        (1 + Math.sin(radians)) /
          (1 - Math.sin(radians)),
      ) /
        (4 * Math.PI)) *
    scale
  );
}

function tileUrl(
  x: number,
  y: number,
  zoom: number,
) {
  const count = 2 ** zoom;
  const wrappedX =
    ((x % count) + count) % count;

  return `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`;
}

export function ApproximateCaretakerMap({
  clientLatitude,
  clientLongitude,
  caretakers,
  focusedCaretakerId,
  onCaretakerPress,
}: ApproximateCaretakerMapProps) {
  const [size, setSize] =
    useState({
      width: 0,
      height: 292,
    });

  const centerX =
    lonToWorldX(
      clientLongitude,
      ZOOM,
    );

  const centerY =
    latToWorldY(
      clientLatitude,
      ZOOM,
    );

  const tiles = useMemo(() => {
    if (!size.width) {
      return [];
    }

    const leftWorld =
      centerX - size.width / 2;
    const topWorld =
      centerY - size.height / 2;

    const startTileX =
      Math.floor(
        leftWorld / TILE_SIZE,
      ) - 1;

    const endTileX =
      Math.floor(
        (leftWorld + size.width) /
          TILE_SIZE,
      ) + 1;

    const startTileY =
      Math.floor(
        topWorld / TILE_SIZE,
      ) - 1;

    const endTileY =
      Math.floor(
        (topWorld + size.height) /
          TILE_SIZE,
      ) + 1;

    const result: Array<{
      key: string;
      x: number;
      y: number;
      left: number;
      top: number;
      uri: string;
    }> = [];

    for (
      let tileX = startTileX;
      tileX <= endTileX;
      tileX += 1
    ) {
      for (
        let tileY = startTileY;
        tileY <= endTileY;
        tileY += 1
      ) {
        result.push({
          key: `${tileX}:${tileY}`,
          x: tileX,
          y: tileY,
          left:
            tileX * TILE_SIZE -
            leftWorld,
          top:
            tileY * TILE_SIZE -
            topWorld,
          uri: tileUrl(
            tileX,
            tileY,
            ZOOM,
          ),
        });
      }
    }

    return result;
  }, [
    centerX,
    centerY,
    size.height,
    size.width,
  ]);

  function markerPosition(
    caretaker: NearbyCaretaker,
  ) {
    const location =
      caretaker.approximateLocation;

    if (!location) {
      return null;
    }

    return {
      left:
        size.width / 2 +
        lonToWorldX(
          location.longitude,
          ZOOM,
        ) -
        centerX,
      top:
        size.height / 2 +
        latToWorldY(
          location.latitude,
          ZOOM,
        ) -
        centerY,
    };
  }

  return (
    <View
      onLayout={event => {
        const {
          width,
          height,
        } =
          event.nativeEvent.layout;

        setSize({
          width,
          height:
            height || 292,
        });
      }}
      style={styles.shell}
    >
      {tiles.map(tile => (
        <Image
          key={tile.key}
          source={{
            uri: tile.uri,
          }}
          style={[
            styles.tile,
            {
              left: tile.left,
              top: tile.top,
            },
          ]}
        />
      ))}

      <View
        pointerEvents="none"
        style={[
          styles.clientPoint,
          {
            left:
              size.width / 2 - 7,
            top:
              size.height / 2 - 7,
          },
        ]}
      />

      {caretakers.map(caretaker => {
        const position =
          markerPosition(caretaker);

        if (!position) {
          return null;
        }

        const focused =
          caretaker.caretakerId ===
          focusedCaretakerId;

        return (
          <Pressable
            key={caretaker.caretakerId}
            accessibilityRole="button"
            accessibilityLabel={`${caretaker.firstName}, ${caretaker.distanceLabel}`}
            onPress={() =>
              onCaretakerPress(caretaker)
            }
            style={[
              styles.marker,
              {
                left:
                  position.left - 31,
                top:
                  position.top - 40,
              },
              focused &&
                styles.markerFocused,
            ]}
          >
            {caretaker.profilePhoto ? (
              <Image
                source={{
                  uri:
                    caretaker.profilePhoto,
                }}
                style={styles.avatar}
              />
            ) : (
              <View
                style={[
                  styles.avatar,
                  styles.avatarFallback,
                ]}
              >
                <Text
                  style={styles.initial}
                >
                  {caretaker.firstName
                    .trim()
                    .slice(0, 1)
                    .toUpperCase()}
                </Text>
              </View>
            )}

            <Text
              numberOfLines={1}
              style={styles.name}
            >
              {caretaker.firstName}
            </Text>
          </Pressable>
        );
      })}

      <View
        pointerEvents="none"
        style={styles.privacyBadge}
      >
        <Text style={styles.privacyText}>
          Approximate Caretaker locations
        </Text>
      </View>

      <View
        pointerEvents="none"
        style={styles.attribution}
      >
        <Text
          style={styles.attributionText}
        >
          © OpenStreetMap contributors
        </Text>
      </View>
    </View>
  );
}

const styles =
  StyleSheet.create({
    shell: {
      height: 292,
      overflow: 'hidden',
      borderRadius: 24,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surfaceMuted,
      position: 'relative',
    },
    tile: {
      position: 'absolute',
      width: TILE_SIZE,
      height: TILE_SIZE,
    },
    clientPoint: {
      position: 'absolute',
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor:
        theme.colors.primary,
      borderWidth: 3,
      borderColor:
        theme.colors.surface,
      zIndex: 5,
    },
    marker: {
      position: 'absolute',
      width: 62,
      alignItems: 'center',
      padding: 4,
      borderRadius: 18,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 2,
      borderColor:
        theme.colors.surface,
      zIndex: 8,
    },
    markerFocused: {
      transform: [{ scale: 1.12 }],
      borderColor:
        theme.colors.primary,
      zIndex: 10,
    },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: 19,
    },
    avatarFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },
    initial: {
      ...theme.typography.label,
      color: theme.colors.primary,
    },
    name: {
      ...theme.typography.label,
      color: theme.colors.text,
      maxWidth: 54,
      marginTop: 2,
    },
    privacyBadge: {
      position: 'absolute',
      left: 10,
      bottom: 10,
      zIndex: 20,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor:
        'rgba(255,255,255,0.94)',
    },
    privacyText: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
    },
    attribution: {
      position: 'absolute',
      right: 8,
      bottom: 6,
      zIndex: 20,
      backgroundColor:
        'rgba(255,255,255,0.78)',
      paddingHorizontal: 4,
      borderRadius: 4,
    },
    attributionText: {
      fontSize: 9,
      color:
        theme.colors.textTertiary,
    },
  });
