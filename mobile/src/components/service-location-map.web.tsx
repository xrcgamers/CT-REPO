import { typography as careTypography } from '@/design/typography';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import * as Location from 'expo-location';

import { mobileTheme as theme } from '@/features/mobile/ui/theme';

type Props = {
  latitude: number;
  longitude: number;
  onChange(
    latitude: number,
    longitude: number,
  ): void;
};

export function ServiceLocationMap({
  latitude,
  longitude,
  onChange,
}: Props) {
  const attemptedInitialLocation =
    useRef(false);

  const [locating, setLocating] =
    useState(false);

  const [locationError, setLocationError] =
    useState<string | null>(null);

  const useCurrentLocation =
    useCallback(async () => {
      if (locating) return;

      setLocating(true);
      setLocationError(null);

      try {
        let permission =
          await Location
            .getForegroundPermissionsAsync();

        if (
          permission.status !==
          'granted'
        ) {
          permission =
            await Location
              .requestForegroundPermissionsAsync();
        }

        if (
          permission.status !==
          'granted'
        ) {
          setLocationError(
            'Location permission is required to use your current position.',
          );
          return;
        }

        const position =
          await Location
            .getCurrentPositionAsync({
              accuracy:
                Location.Accuracy.High,
            });

        onChange(
          position.coords.latitude,
          position.coords.longitude,
        );
      } catch (error) {
        console.warn(
          '[Caretake service location] Could not read current location.',
          error,
        );

        setLocationError(
          'Could not read your current location. Check browser location permission and try again.',
        );
      } finally {
        setLocating(false);
      }
    }, [
      locating,
      onChange,
    ]);

  useEffect(() => {
    if (
      attemptedInitialLocation.current
    ) {
      return;
    }

    attemptedInitialLocation.current =
      true;

    void useCurrentLocation();
  }, [useCurrentLocation]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.icon}>
        ⌖
      </Text>

      <Text style={styles.title}>
        Service location
      </Text>

      <Text style={styles.coords}>
        {latitude.toFixed(6)},{' '}
        {longitude.toFixed(6)}
      </Text>

      <Text style={styles.note}>
        On web, Caretake uses the location
        reported by your browser. Android and
        iOS use the device location service.
      </Text>

      {locationError ? (
        <Text style={styles.error}>
          {locationError}
        </Text>
      ) : null}

      <Pressable
        onPress={
          useCurrentLocation
        }
        disabled={locating}
        style={[
          styles.button,
          locating &&
            styles.buttonDisabled,
        ]}
      >
        {locating ? (
          <ActivityIndicator
            color={
              theme.colors.background
            }
          />
        ) : (
          <Text
            style={
              styles.buttonText
            }
          >
            Use my current location
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    minHeight: 220,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  icon: {
    ...careTypography.body,
    color:
      theme.colors.primaryLight,
  },

  title: {
    ...careTypography.headline,
    marginTop: 8,
    color: theme.colors.text,
  },

  coords: {
    ...careTypography.body,
    marginTop: 6,
    color:
      theme.colors.textSecondary,
  },

  note: {
    ...careTypography.body,
    marginTop: 10,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },

  error: {
    ...careTypography.body,
    marginTop: 10,
    color: theme.colors.danger,
    textAlign: 'center',
  },

  button: {
    marginTop: 14,
    minHeight: 44,
    minWidth: 190,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor:
      theme.colors.primary,
  },

  buttonDisabled: {
    opacity: 0.55,
  },

  buttonText: {
    ...careTypography.button,
    color:
      theme.colors.background,
  },
});
