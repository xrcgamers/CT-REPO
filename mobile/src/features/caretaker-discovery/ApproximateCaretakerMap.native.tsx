import {
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, {
  Marker,
  PROVIDER_DEFAULT,
} from 'react-native-maps';

import {
  mobileTheme as theme,
} from '@/design';
import type {
  ApproximateCaretakerMapProps,
} from './ApproximateCaretakerMap.types';

export function ApproximateCaretakerMap({
  clientLatitude,
  clientLongitude,
  caretakers,
  focusedCaretakerId,
  onCaretakerPress,
}: ApproximateCaretakerMapProps) {
  const mapped = caretakers.filter(
    caretaker =>
      caretaker.approximateLocation != null,
  );

  return (
    <View style={styles.shell}>
      <MapView
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={{
          latitude: clientLatitude,
          longitude: clientLongitude,
          latitudeDelta: 0.055,
          longitudeDelta: 0.055,
        }}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        toolbarEnabled={false}
      >
        {mapped.map(caretaker => {
          const location =
            caretaker.approximateLocation!;

          const focused =
            caretaker.caretakerId ===
            focusedCaretakerId;

          return (
            <Marker
              key={caretaker.caretakerId}
              coordinate={location}
              onPress={() =>
                onCaretakerPress(caretaker)
              }
              tracksViewChanges
              accessibilityLabel={`${caretaker.firstName}, ${caretaker.distanceLabel}`}
            >
              <View
                style={[
                  styles.markerWrap,
                  focused &&
                    styles.markerWrapFocused,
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
                  style={styles.markerName}
                >
                  {caretaker.firstName}
                </Text>
              </View>
            </Marker>
          );
        })}
      </MapView>

      <View
        pointerEvents="none"
        style={styles.privacyBadge}
      >
        <Text style={styles.privacyText}>
          Approximate Caretaker locations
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
      borderColor: theme.colors.border,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    map: {
      flex: 1,
    },
    markerWrap: {
      maxWidth: 88,
      alignItems: 'center',
      padding: 4,
      borderRadius: 18,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 2,
      borderColor:
        theme.colors.surface,
    },
    markerWrapFocused: {
      transform: [{ scale: 1.12 }],
      borderColor:
        theme.colors.primary,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
    },
    avatarFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },
    initial: {
      ...theme.typography.headline,
      color: theme.colors.primary,
    },
    markerName: {
      ...theme.typography.label,
      color: theme.colors.text,
      maxWidth: 78,
      marginTop: 3,
    },
    privacyBadge: {
      position: 'absolute',
      left: 12,
      bottom: 12,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor:
        'rgba(255,255,255,0.94)',
    },
    privacyText: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
    },
  });
