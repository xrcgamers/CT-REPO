import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';

import { ServiceLocationMap } from '@/components/service-location-map';
import { useAuth } from '@/context/auth-context';
import { useBookingDraft } from '@/context/booking-draft-context';
import { createServiceLocation } from '@/lib/booking-api';
import { theme } from '@/lib/theme';

function clean(value: string) {
  const trimmed = value.trim();

  return trimmed || undefined;
}

function buildAddress(
  result: Location.LocationGeocodedAddress,
) {
  if (result.formattedAddress) {
    return result.formattedAddress;
  }

  const street = [
    result.streetNumber,
    result.street,
  ]
    .filter(Boolean)
    .join(' ');

  return [
    result.name,
    street,
    result.city,
    result.district,
    result.region,
    result.country,
  ]
    .filter(Boolean)
    .filter(
      (value, index, values) =>
        values.indexOf(value) === index,
    )
    .join(', ');
}

export default function AddLocationScreen() {
  const { session } = useAuth();

  const { patchDraft } =
    useBookingDraft();

  const [label, setLabel] =
    useState('');

  const [addressText, setAddressText] =
    useState('');

  const [city, setCity] =
    useState('');

  const [district, setDistrict] =
    useState('');

  const [region, setRegion] =
    useState('');

  const [country, setCountry] =
    useState('Uganda');

  const [latitude, setLatitude] =
    useState<number | null>(null);

  const [longitude, setLongitude] =
    useState<number | null>(null);

  const [locating, setLocating] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [touched, setTouched] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const errors = useMemo(() => {
    const values: string[] = [];

    if (!addressText.trim()) {
      values.push(
        'Enter or resolve the service address.',
      );
    } else if (
      addressText.trim().length > 500
    ) {
      values.push(
        'Address must be 500 characters or fewer.',
      );
    }

    if (label.trim().length > 100) {
      values.push(
        'Location label must be 100 characters or fewer.',
      );
    }

    if (city.trim().length > 100) {
      values.push(
        'City must be 100 characters or fewer.',
      );
    }

    if (district.trim().length > 100) {
      values.push(
        'District must be 100 characters or fewer.',
      );
    }

    if (region.trim().length > 100) {
      values.push(
        'Region must be 100 characters or fewer.',
      );
    }

    if (country.trim().length > 100) {
      values.push(
        'Country must be 100 characters or fewer.',
      );
    }

    if (
      latitude === null ||
      latitude < -90 ||
      latitude > 90
    ) {
      values.push(
        'A valid latitude is required.',
      );
    }

    if (
      longitude === null ||
      longitude < -180 ||
      longitude > 180
    ) {
      values.push(
        'A valid longitude is required.',
      );
    }

    return values;
  }, [
    addressText,
    city,
    country,
    district,
    label,
    latitude,
    longitude,
    region,
  ]);

  const reverseGeocode =
    useCallback(
      async (
        lat: number,
        lng: number,
      ) => {
        try {
          const results =
            await Location.reverseGeocodeAsync({
              latitude: lat,
              longitude: lng,
            });

          const first =
            results[0];

          if (!first) {
            return;
          }

          const address =
            buildAddress(first);

          if (address) {
            setAddressText(
              address.slice(
                0,
                500,
              ),
            );
          }

          setCity(
            first.city ?? '',
          );

          setDistrict(
            first.district ?? '',
          );

          setRegion(
            first.region ?? '',
          );

          setCountry(
            first.country ??
              'Uganda',
          );
        } catch {
          /*
           * Coordinates remain valid.
           * The Client can still
           * enter/edit the address.
           */
        }
      },
      [],
    );

  const useCurrentLocation =
    useCallback(
      async (
        requestPermission = true,
      ) => {
        if (locating) {
          return;
        }

        setLocating(true);
        setError(null);

        try {
          let permission =
            await Location
              .getForegroundPermissionsAsync();

          /*
           * On initial screen load we do
           * not unnecessarily trigger a
           * permission dialog.
           *
           * Pressing "Use my current
           * location" explicitly requests
           * permission when required.
           */
          if (
            permission.status !==
              'granted' &&
            requestPermission
          ) {
            permission =
              await Location
                .requestForegroundPermissionsAsync();
          }

          if (
            permission.status !==
            'granted'
          ) {
            if (
              requestPermission
            ) {
              setError(
                'Location permission is needed to use your current position. Allow location access and try again.',
              );
            }

            return;
          }

          const position =
            await Location
              .getCurrentPositionAsync({
                accuracy:
                  Location.Accuracy.High,
              });

          const lat =
            position.coords.latitude;

          const lng =
            position.coords.longitude;

          setLatitude(lat);
          setLongitude(lng);

          await reverseGeocode(
            lat,
            lng,
          );
        } catch {
          setError(
            'We could not determine your current location. Check location services and try again.',
          );
        } finally {
          setLocating(false);
        }
      },
      [
        locating,
        reverseGeocode,
      ],
    );

  /*
   * If the Client has already granted
   * location permission, automatically
   * use the current device position when
   * this screen opens.
   */
  useEffect(() => {
    void useCurrentLocation(
      false,
    );

    // Run once when this screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function updateMarker(
    lat: number,
    lng: number,
  ) {
    setLatitude(lat);
    setLongitude(lng);
    setError(null);

    await reverseGeocode(
      lat,
      lng,
    );
  }

  async function save() {
    setTouched(true);
    setError(null);

    if (
      errors.length > 0 ||
      latitude === null ||
      longitude === null
    ) {
      return;
    }

    if (
      !session?.accessToken
    ) {
      setError(
        'Your session has expired. Please sign in again.',
      );

      return;
    }

    setSaving(true);

    try {
      const response =
        await createServiceLocation(
          session.accessToken,
          {
            label:
              clean(label),

            addressText:
              addressText.trim(),

            city:
              clean(city),

            district:
              clean(district),

            region:
              clean(region),

            country:
              clean(country),

            latitude,
            longitude,
          },
        );

      /*
       * The newly confirmed service
       * location becomes the booking
       * location.
       *
       * Any CT selected for another
       * location must be cleared because
       * proximity/eligibility may change.
       */
      patchDraft({
        serviceLocationId:
          response.data.id,

        preferredCaretakerId:
          undefined,
      });

      /*
       * Correct booking sequence:
       *
       * Location
       *   -> Choose caretaker
       *   -> Details
       *   -> Review
       */
      router.replace(
        '/(client)/booking-caretaker',
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not save this service location.',
      );
    } finally {
      setSaving(false);
    }
  }

  function goBack() {
    /*
     * Do not use router.back() here.
     *
     * Booking screens have a known
     * workflow and browser/tab history
     * may otherwise return the Client to
     * Recent.
     */
    router.replace(
      '/(client)/booking-location',
    );
  }

  return (
    <SafeAreaView
      style={styles.safe}
    >
      <ScrollView
        contentContainerStyle={
          styles.screen
        }
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={goBack}
          style={styles.back}
        >
          <Text
            style={
              styles.backText
            }
          >
            ‹ Back
          </Text>
        </Pressable>

        <Text
          style={styles.step}
        >
          SERVICE LOCATION
        </Text>

        <Text
          style={styles.title}
        >
          Add care location
        </Text>

        <Text
          style={styles.body}
        >
          Use your device location,
          confirm the pin on the map,
          then review the address before
          saving.
        </Text>

        <Pressable
          onPress={() =>
            void useCurrentLocation(
              true,
            )
          }
          disabled={locating}
          style={[
            styles.locationButton,
            locating &&
              styles.disabled,
          ]}
        >
          {locating ? (
            <>
              <ActivityIndicator
                color={
                  theme.colors
                    .primaryLight
                }
              />

              <Text
                style={
                  styles
                    .locationButtonText
                }
              >
                Finding your location…
              </Text>
            </>
          ) : (
            <>
              <Text
                style={
                  styles.locationIcon
                }
              >
                ⌖
              </Text>

              <Text
                style={
                  styles
                    .locationButtonText
                }
              >
                Use my current location
              </Text>
            </>
          )}
        </Pressable>

        {latitude !== null &&
        longitude !== null ? (
          <>
            <View
              style={
                styles.locationStatus
              }
            >
              <View
                style={
                  styles.statusDot
                }
              />

              <View
                style={
                  styles.statusCopy
                }
              >
                <Text
                  style={
                    styles.statusTitle
                  }
                >
                  Device location found
                </Text>

                <Text
                  style={
                    styles.statusText
                  }
                >
                  Confirm the pin before
                  saving this care
                  location.
                </Text>
              </View>
            </View>

            <View
              style={
                styles.mapWrap
              }
            >
              <ServiceLocationMap
                latitude={
                  latitude
                }
                longitude={
                  longitude
                }
                onChange={
                  updateMarker
                }
              />

              <Text
                style={
                  styles.mapHint
                }
              >
                Drag the pin if the care
                address is slightly
                different from your
                device position.
              </Text>
            </View>
          </>
        ) : null}

        <Field
          label="Location label"
          value={label}
          onChangeText={
            setLabel
          }
          placeholder="Home, Mum's house, Office..."
          maxLength={100}
          optional
        />

        <Field
          label="Address"
          value={addressText}
          onChangeText={
            setAddressText
          }
          placeholder="Full service address"
          maxLength={500}
          multiline
        />

        <View
          style={
            styles.twoColumn
          }
        >
          <View
            style={
              styles.column
            }
          >
            <Field
              label="City"
              value={city}
              onChangeText={
                setCity
              }
              placeholder="Kampala"
              maxLength={100}
              optional
            />
          </View>

          <View
            style={
              styles.column
            }
          >
            <Field
              label="District"
              value={district}
              onChangeText={
                setDistrict
              }
              placeholder="Kampala"
              maxLength={100}
              optional
            />
          </View>
        </View>

        <View
          style={
            styles.twoColumn
          }
        >
          <View
            style={
              styles.column
            }
          >
            <Field
              label="Region"
              value={region}
              onChangeText={
                setRegion
              }
              placeholder="Central"
              maxLength={100}
              optional
            />
          </View>

          <View
            style={
              styles.column
            }
          >
            <Field
              label="Country"
              value={country}
              onChangeText={
                setCountry
              }
              placeholder="Uganda"
              maxLength={100}
              optional
            />
          </View>
        </View>

        {touched &&
        errors.length > 0 ? (
          <View
            style={
              styles.errorBox
            }
          >
            {errors.map(
              (item) => (
                <Text
                  key={item}
                  style={
                    styles.errorText
                  }
                >
                  • {item}
                </Text>
              ),
            )}
          </View>
        ) : null}

        {error ? (
          <View
            style={
              styles.errorBox
            }
          >
            <Text
              style={
                styles.errorText
              }
            >
              {error}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() =>
            void save()
          }
          disabled={saving}
          style={[
            styles.primary,
            saving &&
              styles.disabled,
          ]}
        >
          {saving ? (
            <ActivityIndicator
              color={
                theme.colors
                  .midnight
              }
            />
          ) : (
            <Text
              style={
                styles.primaryText
              }
            >
              Save & use this location
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  optional,
  ...props
}: {
  label: string;
  optional?: boolean;
} & React.ComponentProps<
  typeof TextInput
>) {
  return (
    <View
      style={styles.field}
    >
      <View
        style={
          styles.fieldHeader
        }
      >
        <Text
          style={styles.label}
        >
          {label}
        </Text>

        {optional ? (
          <Text
            style={
              styles.optional
            }
          >
            Optional
          </Text>
        ) : null}
      </View>

      <TextInput
        {...props}
        placeholderTextColor={
          theme.colors.muted
        }
        style={[
          styles.input,
          props.multiline &&
            styles.multiline,
        ]}
      />
    </View>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.midnight,
    },

    screen: {
      flexGrow: 1,
      padding: 22,
      paddingBottom: 38,
    },

    back: {
      minHeight: 44,
      justifyContent:
        'center',
      alignSelf:
        'flex-start',
    },

    backText: {
      color:
        theme.colors.primaryLight,
      fontSize: 15,
      fontWeight: '700',
    },

    step: {
      marginTop: 18,
      color:
        theme.colors.primaryLight,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.7,
    },

    title: {
      marginTop: 9,
      color:
        theme.colors.white,
      fontSize: 29,
      fontWeight: '800',
    },

    body: {
      marginTop: 8,
      color:
        theme.colors.muted,
      fontSize: 14,
      lineHeight: 21,
    },

    locationButton: {
      marginTop: 22,
      minHeight: 54,
      paddingHorizontal: 16,
      borderRadius: 15,

      flexDirection: 'row',
      gap: 9,

      alignItems: 'center',
      justifyContent:
        'center',

      backgroundColor:
        'rgba(35,169,189,0.10)',

      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    locationIcon: {
      color:
        theme.colors.primaryLight,
      fontSize: 21,
    },

    locationButtonText: {
      color:
        theme.colors.primaryLight,
      fontSize: 14,
      fontWeight: '800',
    },

    locationStatus: {
      marginTop: 14,
      padding: 13,
      borderRadius: 14,

      flexDirection: 'row',
      alignItems: 'center',

      backgroundColor:
        'rgba(46,204,113,0.07)',

      borderWidth: 1,
      borderColor:
        'rgba(46,204,113,0.25)',
    },

    statusDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor:
        theme.colors.success,
    },

    statusCopy: {
      flex: 1,
      marginLeft: 10,
    },

    statusTitle: {
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '800',
    },

    statusText: {
      marginTop: 2,
      color:
        theme.colors.muted,
      fontSize: 10,
      lineHeight: 15,
    },

    mapWrap: {
      marginTop: 17,
    },

    mapHint: {
      marginTop: 8,
      color:
        theme.colors.muted,
      fontSize: 11,
      lineHeight: 17,
    },

    field: {
      marginTop: 18,
    },

    fieldHeader: {
      marginBottom: 8,

      flexDirection: 'row',

      justifyContent:
        'space-between',
    },

    label: {
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '800',
    },

    optional: {
      color:
        theme.colors.muted,
      fontSize: 10,
    },

    input: {
      minHeight: 52,

      paddingHorizontal: 14,

      borderRadius: 14,
      borderWidth: 1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.onyx,

      color:
        theme.colors.white,

      fontSize: 14,
    },

    multiline: {
      minHeight: 92,
      paddingTop: 14,

      textAlignVertical:
        'top',
    },

    twoColumn: {
      flexDirection: 'row',
      gap: 10,
    },

    column: {
      flex: 1,
    },

    errorBox: {
      marginTop: 16,
      padding: 13,

      borderRadius: 13,
      borderWidth: 1,

      borderColor:
        'rgba(231,76,60,0.45)',

      backgroundColor:
        'rgba(231,76,60,0.08)',

      gap: 4,
    },

    errorText: {
      color: '#FF9C91',
      fontSize: 12,
      lineHeight: 18,
    },

    primary: {
      marginTop: 24,
      minHeight: 56,

      borderRadius: 14,

      alignItems: 'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.primary,
    },

    disabled: {
      opacity: 0.45,
    },

    primaryText: {
      color:
        theme.colors.midnight,

      fontSize: 15,
      fontWeight: '900',
    },
  });