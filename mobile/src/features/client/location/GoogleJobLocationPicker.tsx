import * as Location from 'expo-location';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';
import {
  autocompletePlaces,
  createPlacesSessionToken,
  resolvePlace,
  reverseGeocode,
  type Coordinate,
  type PlaceSuggestion,
} from '@/lib/google-location';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  JobLocationMap,
} from './JobLocationMap';

export type JobLocationSelection = {
  coordinate: Coordinate;
  address: string;
  providerPlaceId?: string | null;
  source:
    | 'CURRENT_LOCATION'
    | 'GOOGLE_PLACE'
    | 'MAP_PIN';
};

type Props = {
  accessToken: string;
  coordinate: Coordinate | null;
  address: string;
  providerPlaceId?: string | null;
  onChange(
    selection: JobLocationSelection,
  ): void;
};

function gpsAddress(
  coordinate: Coordinate,
) {
  return `GPS location · ${coordinate.latitude.toFixed(
    6,
  )}, ${coordinate.longitude.toFixed(6)}`;
}

export function GoogleJobLocationPicker({
  accessToken,
  coordinate,
  address,
  providerPlaceId,
  onChange,
}: Props) {
  const [query, setQuery] =
    useState('');
  const [suggestions, setSuggestions] =
    useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] =
    useState(false);
  const [locating, setLocating] =
    useState(false);
  const [resolvingPin, setResolvingPin] =
    useState(false);
  const [error, setError] =
    useState('');

  const [
    usingGpsFallback,
    setUsingGpsFallback,
  ] = useState(false);

  const sessionTokenRef =
    useRef(
      createPlacesSessionToken(),
    );

  const attemptedDefault =
    useRef(false);

  const bias =
    useMemo(
      () => coordinate,
      [coordinate],
    );

  async function useCurrentLocation() {
    setLocating(true);
    setError('');

    try {
      const permission =
        await Location
          .requestForegroundPermissionsAsync();

      if (
        permission.status !==
        'granted'
      ) {
        throw new Error(
          'Location permission is required to use your current location.',
        );
      }

      const current =
        await Location
          .getCurrentPositionAsync({
            accuracy:
              Location.Accuracy.High,
          });

      const next = {
        latitude:
          current.coords.latitude,
        longitude:
          current.coords.longitude,
      };

      /*
       * Coordinates are authoritative.
       *
       * Lock them immediately so a Google reverse-geocoding
       * outage, missing API key or temporary network failure
       * never prevents the Client from confirming the job
       * location.
       */
      onChange({
        coordinate: next,
        address: gpsAddress(next),
        providerPlaceId: null,
        source:
          'CURRENT_LOCATION',
      });

      setUsingGpsFallback(true);
      setQuery('');
      setSuggestions([]);

      try {
        const resolved =
          await reverseGeocode(
            accessToken,
            next,
          );

        onChange({
          coordinate: next,
          address:
            resolved.address,
          providerPlaceId:
            resolved.placeId ??
            null,
          source:
            'CURRENT_LOCATION',
        });

        setUsingGpsFallback(false);
      } catch {
        /*
         * Keep the exact GPS destination. Google enriches
         * the location when available; it does not own the
         * booking coordinates.
         */
        setUsingGpsFallback(true);
      }
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not access your device location. Search Google Maps or choose the location manually.',
        ),
      );
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    if (
      attemptedDefault.current ||
      coordinate
    ) {
      return;
    }

    attemptedDefault.current =
      true;

    void useCurrentLocation();
  }, [coordinate]);

  useEffect(() => {
    if (
      query.trim().length < 3
    ) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;

    const timer =
      setTimeout(() => {
        setSearching(true);
        setError('');

        void autocompletePlaces(
          accessToken,
          query,
          sessionTokenRef.current,
          bias,
        )
          .then(items => {
            if (!cancelled) {
              setSuggestions(
                items.slice(0, 6),
              );
            }
          })
          .catch((e: unknown) => {
            if (!cancelled) {
              setSuggestions([]);
              setError(
                getUserErrorMessage(
                  e,
                  'We could not search Google Maps right now.',
                ),
              );
            }
          })
          .finally(() => {
            if (!cancelled) {
              setSearching(false);
            }
          });
      }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    accessToken,
    bias?.latitude,
    bias?.longitude,
    query,
  ]);

  async function selectSuggestion(
    suggestion: PlaceSuggestion,
  ) {
    setSearching(true);
    setError('');

    try {
      const resolved =
        await resolvePlace(
          accessToken,
          suggestion.placeId,
          sessionTokenRef.current,
        );

      onChange({
        coordinate: {
          latitude:
            resolved.latitude,
          longitude:
            resolved.longitude,
        },
        address:
          resolved.address,
        providerPlaceId:
          resolved.placeId,
        source:
          'GOOGLE_PLACE',
      });

      setUsingGpsFallback(false);

      setQuery(
        resolved.address,
      );
      setSuggestions([]);

      sessionTokenRef.current =
        createPlacesSessionToken();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not open that Google Maps place. Please choose another result.',
        ),
      );
    } finally {
      setSearching(false);
    }
  }

  async function movePin(
    next: Coordinate,
  ) {
    onChange({
      coordinate: next,
      address: gpsAddress(next),
      providerPlaceId: null,
      source: 'MAP_PIN',
    });

    setUsingGpsFallback(true);
    setResolvingPin(true);

    try {
      const resolved =
        await reverseGeocode(
          accessToken,
          next,
        );

      onChange({
        coordinate: next,
        address:
          resolved.address,
        providerPlaceId:
          resolved.placeId ??
          null,
        source: 'MAP_PIN',
      });

      setUsingGpsFallback(false);
    } catch {
      /*
       * The moved pin itself is enough to execute the job.
       * Keep exact coordinates and the GPS label.
       */
      setUsingGpsFallback(true);
    } finally {
      setResolvingPin(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.searchShell}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoCapitalize="words"
          autoCorrect={false}
          placeholder="Search Google Maps"
          placeholderTextColor={
            theme.colors.textTertiary
          }
          style={styles.input}
        />

        {searching ? (
          <ActivityIndicator
            color={
              theme.colors.primary
            }
          />
        ) : null}
      </View>

      {suggestions.length > 0 ? (
        <View
          style={
            styles.suggestions
          }
        >
          {suggestions.map(
            suggestion => (
              <Pressable
                key={
                  suggestion.placeId
                }
                accessibilityRole="button"
                onPress={() =>
                  void selectSuggestion(
                    suggestion,
                  )
                }
                style={
                  styles.suggestion
                }
              >
                <Text
                  style={
                    styles.suggestionText
                  }
                >
                  {suggestion.text}
                </Text>
              </Pressable>
            ),
          )}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={locating}
        onPress={() =>
          void useCurrentLocation()
        }
        style={
          styles.currentButton
        }
      >
        {locating ? (
          <ActivityIndicator
            color={
              theme.colors.primary
            }
          />
        ) : (
          <Text
            style={
              styles.currentIcon
            }
          >
            ◎
          </Text>
        )}

        <View style={styles.flex}>
          <Text
            style={
              styles.currentTitle
            }
          >
            Use my current location
          </Text>
          <Text
            style={
              styles.currentMeta
            }
          >
            Default for this booking only
          </Text>
        </View>
      </Pressable>

      {coordinate ? (
        <>
          <JobLocationMap
            coordinate={coordinate}
            onCoordinateChange={
              next =>
                void movePin(next)
            }
          />

          <View
            style={
              styles.confirmed
            }
          >
            <View
              style={
                styles.confirmedDot
              }
            />
            <View style={styles.flex}>
              <Text
                style={
                  styles.confirmedLabel
                }
              >
                JOB LOCATION
              </Text>
              <Text
                style={
                  styles.confirmedAddress
                }
              >
                {address ||
                  'Selected care location'}
              </Text>
              {providerPlaceId &&
              !usingGpsFallback ? (
                <Text
                  style={
                    styles.confirmedMeta
                  }
                >
                  Google Maps place confirmed
                </Text>
              ) : (
                <Text
                  style={
                    styles.confirmedMeta
                  }
                >
                  GPS coordinates locked
                </Text>
              )}

              {usingGpsFallback ? (
                <Text
                  style={
                    styles.fallbackMeta
                  }
                >
                  Address lookup is unavailable. CareTake will use these exact coordinates for the job.
                </Text>
              ) : null}

              {resolvingPin ? (
                <Text
                  style={
                    styles.confirmedMeta
                  }
                >
                  Looking up address…
                </Text>
              ) : null}
            </View>
          </View>
        </>
      ) : (
        <View style={styles.emptyMap}>
          <Text
            style={
              styles.emptyTitle
            }
          >
            Choose the care location
          </Text>
          <Text
            style={
              styles.emptyText
            }
          >
            Current location is the default,
            or search Google Maps above.
          </Text>
        </View>
      )}

      {error ? (
        <Text style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Text style={styles.privacy}>
        CareTake stores the confirmed job
        coordinates on this booking. Moving
        your phone later does not move the
        job location.
      </Text>
    </View>
  );
}

const styles =
  StyleSheet.create({
    wrapper: {
      gap: 12,
    },
    searchShell: {
      minHeight: 52,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    input: {
      flex: 1,
      minWidth: 0,
      ...theme.typography.body,
      color: theme.colors.text,
      paddingVertical: 12,
    },
    suggestions: {
      overflow: 'hidden',
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },
    suggestion: {
      minHeight: 48,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      borderBottomColor:
        theme.colors.border,
    },
    suggestionText: {
      ...theme.typography.body,
      color: theme.colors.text,
    },
    currentButton: {
      minHeight: 58,
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor:
        theme.colors.primarySoft,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    currentIcon: {
      ...theme.typography.title,
      color: theme.colors.primary,
    },
    currentTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    currentMeta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 2,
    },
    confirmed: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 14,
      borderRadius: 18,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    confirmedDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      marginTop: 5,
      backgroundColor:
        theme.colors.success,
    },
    confirmedLabel: {
      ...theme.typography.status,
      color: theme.colors.primary,
    },
    confirmedAddress: {
      ...theme.typography.bodyMedium,
      color: theme.colors.text,
      marginTop: 2,
    },
    confirmedMeta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 3,
    },
    fallbackMeta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 5,
    },
    emptyMap: {
      minHeight: 180,
      borderRadius: 24,
      backgroundColor:
        theme.colors.surfaceMuted,
      padding: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    emptyText: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 4,
    },
    privacy: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
    },
    error: {
      ...theme.typography.secondary,
      color: theme.colors.danger,
    },
    flex: {
      flex: 1,
      minWidth: 0,
    },
  });
