// CARETAKE_LOCATION_PICKER_LIST_ONLY_V1_2
// CARETAKE_LOCATION_PICKER_LIST_ONLY_V1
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

function displayAddress(
  value: string,
) {
  const clean =
    value.trim();

  if (
    !clean ||
    /^GPS location/i.test(clean) ||
    /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(
      clean,
    )
  ) {
    return {
      primary: 'Current location',
      secondary:
        'Exact pin saved for your caretaker',
    };
  }

  const parts =
    clean
      .split(',')
      .map(part => part.trim())
      .filter(Boolean);

  return {
    primary:
      parts[0] ?? clean,
    secondary:
      parts.length > 1
        ? parts
            .slice(1)
            .join(', ')
        : 'Exact pin saved for your caretaker',
  };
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
  const [error, setError] =
    useState('');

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

  const confirmedLocation =
    useMemo(
      () =>
        coordinate
          ? displayAddress(address)
          : null,
      [address, coordinate],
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
       * Use a human label while reverse geocoding runs.
       */
      onChange({
        coordinate: next,
        address:
          'Current location',
        providerPlaceId: null,
        source:
          'CURRENT_LOCATION',
      });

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
      } catch {
        /*
         * Exact coordinates remain on the booking even if
         * the human-readable address cannot be enriched.
         */
      }
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not access your device location. Search for a place, landmark or address instead.',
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
    const trimmed =
      query.trim();

    if (
      trimmed.length < 3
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
          trimmed,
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
                  'We could not search locations right now.',
                ),
              );
            }
          })
          .finally(() => {
            if (!cancelled) {
              setSearching(false);
            }
          });
      }, 280);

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
          'We could not open that location. Please choose another result.',
        ),
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.searchShell}>
        <TextInput
          value={query}
          onChangeText={value => {
            setQuery(value);
            setError('');
          }}
          autoCapitalize="words"
          autoCorrect={false}
          placeholder="Search place, landmark or address"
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
          accessibilityLabel="Location search results"
          style={
            styles.suggestions
          }
        >
          {suggestions.map(
            (suggestion, index) => (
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
                style={[
                  styles.suggestion,
                  index ===
                    suggestions.length - 1 &&
                    styles.suggestionLast,
                ]}
              >
                <View
                  style={
                    styles.resultMarker
                  }
                >
                  <Text
                    style={
                      styles.resultMarkerText
                    }
                  >
                    •
                  </Text>
                </View>

                <View
                  style={styles.flex}
                >
                  <Text
                    numberOfLines={2}
                    style={
                      styles.suggestionText
                    }
                  >
                    {suggestion.text}
                  </Text>
                  <Text
                    style={
                      styles.suggestionMeta
                    }
                  >
                    Tap to use this location
                  </Text>
                </View>
              </Pressable>
            ),
          )}
        </View>
      ) : query.trim().length >= 3 &&
        !searching ? (
        <View
          style={
            styles.emptyResults
          }
        >
          <Text
            style={
              styles.emptyResultsTitle
            }
          >
            No matching places found
          </Text>
          <Text
            style={
              styles.emptyResultsText
            }
          >
            Try a nearby landmark, road, building or area name.
          </Text>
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
            Exact pin for this booking
          </Text>
        </View>
      </Pressable>

      {confirmedLocation ? (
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
              CARE LOCATION
            </Text>

            <Text
              numberOfLines={1}
              style={
                styles.confirmedAddress
              }
            >
              {confirmedLocation.primary}
            </Text>

            <Text
              numberOfLines={2}
              style={
                styles.confirmedMeta
              }
            >
              {confirmedLocation.secondary}
            </Text>

            {providerPlaceId ? (
              <Text
                style={
                  styles.confirmedProvider
                }
              >
                Google place confirmed
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {error ? (
        <Text style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Text style={styles.privacy}>
        The client sees the place or landmark. CareTake keeps the exact coordinates for caretaker navigation.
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
      color:
        theme.colors.text,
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
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      borderBottomColor:
        theme.colors.border,
    },

    suggestionLast: {
      borderBottomWidth: 0,
    },

    resultMarker: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    resultMarkerText: {
      ...theme.typography.title,
      lineHeight: 20,
      color:
        theme.colors.primary,
    },

    suggestionText: {
      ...theme.typography.bodyMedium,
      color:
        theme.colors.text,
    },

    suggestionMeta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 2,
    },

    emptyResults: {
      paddingHorizontal: 14,
      paddingVertical: 16,
      borderRadius: 18,
      backgroundColor:
        theme.colors.surfaceMuted,
    },

    emptyResultsTitle: {
      ...theme.typography.bodyMedium,
      color:
        theme.colors.text,
    },

    emptyResultsText: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 3,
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
      color:
        theme.colors.primary,
    },

    currentTitle: {
      ...theme.typography.cardTitle,
      color:
        theme.colors.text,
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
      paddingHorizontal: 14,
      paddingVertical: 12,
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
        theme.colors.primary,
    },

    confirmedLabel: {
      ...theme.typography.status,
      color:
        theme.colors.primary,
    },

    confirmedAddress: {
      ...theme.typography.bodyMedium,
      color:
        theme.colors.text,
      marginTop: 2,
    },

    confirmedMeta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 3,
    },

    confirmedProvider: {
      ...theme.typography.caption,
      color:
        theme.colors.primary,
      marginTop: 4,
    },

    privacy: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
    },

    error: {
      ...theme.typography.secondary,
      color:
        theme.colors.danger,
    },

    flex: {
      flex: 1,
      minWidth: 0,
    },
  });
