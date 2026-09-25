import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import * as Location from 'expo-location';
import {
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  ApproximateCaretakerMap,
} from '@/features/caretaker-discovery/ApproximateCaretakerMap';
import {
  useAuth,
} from '@/context/auth-context';
import {
  listNearbyCaretakers,
} from '@/lib/booking-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';
import type {
  NearbyCaretaker,
  ServiceType,
} from '@/types/booking';

const SERVICES: Array<{
  type: ServiceType;
  label: string;
}> = [
  {
    type: 'BABY_CARE',
    label: 'Baby Care',
  },
  {
    type: 'ELDERLY_CARE',
    label: 'Elderly',
  },
  {
    type: 'SPECIAL_NEEDS_CARE',
    label: 'Special Needs',
  },
  {
    type: 'HOME_CARE',
    label: 'Home Care',
  },
];

type Coordinate = {
  latitude: number;
  longitude: number;
};

export function NearbyCaretakersSection({
  initialServiceType,
  onChooseCaretaker,
}: {
  initialServiceType?: ServiceType;
  onChooseCaretaker(
    serviceType: ServiceType,
    caretaker: NearbyCaretaker,
  ): void;
}) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { session } = useAuth();

  const [
    serviceType,
    setServiceType,
  ] = useState<ServiceType>(
    initialServiceType ??
      'BABY_CARE',
  );

  const [coordinate, setCoordinate] =
    useState<Coordinate | null>(
      null,
    );

  const [items, setItems] =
    useState<NearbyCaretaker[]>(
      [],
    );

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [
    focusedCaretakerId,
    setFocusedCaretakerId,
  ] = useState<string | null>(
    null,
  );

  const focused =
    useMemo(
      () =>
        items.find(
          item =>
            item.caretakerId ===
            focusedCaretakerId,
        ) ?? null,
      [
        focusedCaretakerId,
        items,
      ],
    );

  useEffect(() => {
    let cancelled = false;

    async function getClientPosition() {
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
          if (!cancelled) {
            setError(
              'Allow location while using CareTake to see available Caretakers nearby.',
            );
          }
          return;
        }

        const current =
          await Location
            .getCurrentPositionAsync({
              accuracy:
                Location.Accuracy.Balanced,
            });

        if (!cancelled) {
          setCoordinate({
            latitude:
              current.coords.latitude,
            longitude:
              current.coords.longitude,
          });
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(
            getUserErrorMessage(
              e,
              'We could not determine your location.',
            ),
          );
        }
      }
    }

    void getClientPosition();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      !session?.accessToken ||
      !coordinate
    ) {
      return;
    }

    let cancelled = false;

    setLoading(true);
    setError('');
    setFocusedCaretakerId(
      null,
    );

    void listNearbyCaretakers(
      session.accessToken,
      {
        serviceType,
        latitude:
          coordinate.latitude,
        longitude:
          coordinate.longitude,
      },
    )
      .then(response => {
        if (!cancelled) {
          setItems(
            response.data.caretakers ??
              [],
          );
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setItems([]);
          setError(
            getUserErrorMessage(
              e,
              'We could not load nearby Caretakers.',
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    coordinate?.latitude,
    coordinate?.longitude,
    serviceType,
    session?.accessToken,
  ]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.heading}>
        <Text style={styles.title}>
          Nearby Caretakers
        </Text>
        <Text style={styles.subtitle}>
          Live availability near you.
          Caretaker positions are
          intentionally approximate.
        </Text>
      </View>

      <View
        style={styles.chips}
      >
        {SERVICES.map(service => {
          const selected =
            service.type ===
            serviceType;

          return (
            <Pressable
              key={service.type}
              accessibilityRole="button"
              accessibilityState={{
                selected,
              }}
              onPress={() =>
                setServiceType(
                  service.type,
                )
              }
              style={[
                styles.chip,
                selected &&
                  styles.chipSelected,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selected &&
                    styles.chipTextSelected,
                ]}
              >
                {service.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {coordinate ? (
        <View style={styles.mapWrap}>
          <ApproximateCaretakerMap
            clientLatitude={
              coordinate.latitude
            }
            clientLongitude={
              coordinate.longitude
            }
            caretakers={items}
            focusedCaretakerId={
              focusedCaretakerId
            }
            onCaretakerPress={
              caretaker =>
                setFocusedCaretakerId(
                  caretaker.caretakerId,
                )
            }
          />

          {loading ? (
            <View
              pointerEvents="none"
              style={styles.loadingOverlay}
            >
              <ActivityIndicator
                color={
                  theme.colors.primary
                }
              />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.mapPlaceholder}>
          <ActivityIndicator
            color={
              theme.colors.primary
            }
          />
          <Text
            style={
              styles.placeholderText
            }
          >
            Finding your location…
          </Text>
        </View>
      )}

      {!loading &&
      coordinate &&
      items.length === 0 ? (
        <View style={styles.empty}>
          <Text
            style={
              styles.emptyTitle
            }
          >
            No {SERVICES.find(
              item =>
                item.type ===
                serviceType,
            )?.label.toLowerCase()}{' '}
            Caretakers available nearby
            right now
          </Text>
          <Text
            style={
              styles.emptyText
            }
          >
            This can happen when eligible
            Caretakers are already assigned,
            reserved or offline. CareTake can
            still search again when you book.
          </Text>
        </View>
      ) : null}

      {focused ? (
        <View style={styles.profileCard}>
          {focused.profilePhoto ? (
            <Image
              source={{
                uri:
                  focused.profilePhoto,
              }}
              style={styles.photo}
            />
          ) : (
            <View
              style={[
                styles.photo,
                styles.photoFallback,
              ]}
            >
              <Text
                style={styles.initial}
              >
                {focused.firstName
                  .slice(0, 1)
                  .toUpperCase()}
              </Text>
            </View>
          )}

          <View style={styles.profileCopy}>
            <Text
              style={styles.name}
            >
              {focused.firstName}
            </Text>
            <Text
              style={styles.meta}
            >
              CareTake approved
              {' · '}
              {focused.distanceLabel}
            </Text>
            <Text
              style={styles.meta}
            >
              {focused.totalRatings > 0
                ? `${Number(
                    focused.rating,
                  ).toFixed(1)} ★`
                : 'New'}
              {' · '}
              {focused.totalJobs ?? 0}{' '}
              completed jobs
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              onChooseCaretaker(
                serviceType,
                focused,
              )
            }
            style={styles.choose}
          >
            <Text
              style={
                styles.chooseText
              }
            >
              Choose
            </Text>
          </Pressable>
        </View>
      ) : null}

      {error ? (
        <Text style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
    wrapper: {
      gap: 12,
    },
    heading: {
      gap: 3,
    },
    title: {
      ...theme.typography.sectionTitle,
      color: theme.colors.text,
    },
    subtitle: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius:
        theme.radius.pill,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },
    chipSelected: {
      borderColor:
        theme.colors.primary,
      backgroundColor:
        theme.colors.primarySoft,
    },
    chipText: {
      ...theme.typography.label,
      color:
        theme.colors.textSecondary,
    },
    chipTextSelected: {
      color: theme.colors.primary,
    },
    mapWrap: {
      position: 'relative',
    },
    loadingOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 24,
      backgroundColor:
        'rgba(255,255,255,0.58)',
    },
    mapPlaceholder: {
      height: 292,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    placeholderText: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
    },
    empty: {
      padding: 14,
      borderRadius: 18,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    emptyTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    emptyText: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
      marginTop: 4,
    },
    profileCard: {
      padding: 12,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    photo: {
      width: 48,
      height: 48,
      borderRadius: 24,
    },
    photoFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },
    initial: {
      ...theme.typography.cardTitle,
      color: theme.colors.primary,
    },
    profileCopy: {
      flex: 1,
      minWidth: 0,
    },
    name: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    meta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 2,
    },
    choose: {
      minHeight: 40,
      justifyContent: 'center',
      paddingHorizontal: 13,
      borderRadius: 14,
      backgroundColor:
        theme.colors.primary,
    },
    chooseText: {
      ...theme.typography.button,
      color:
        theme.colors.textInverse,
    },
    error: {
      ...theme.typography.secondary,
      color: theme.colors.danger,
    },
  }); }