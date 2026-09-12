import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  mobileTheme as theme,
} from '@/design';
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

import {
  ApproximateCaretakerMap,
} from './ApproximateCaretakerMap';

type Props = {
  accessToken: string;
  serviceType: ServiceType;
  latitude: number;
  longitude: number;
  selectedCaretakerId?: string | null;
  onSelect(
    caretakerId: string | null,
  ): void;
};

export function CaretakerDiscoveryStep({
  accessToken,
  serviceType,
  latitude,
  longitude,
  selectedCaretakerId,
  onSelect,
}: Props) {
  const [items, setItems] =
    useState<NearbyCaretaker[]>([]);
  const [loading, setLoading] =
    useState(true);
  const [error, setError] =
    useState('');
  const [
    focusedCaretakerId,
    setFocusedCaretakerId,
  ] =
    useState<string | null>(
      selectedCaretakerId ?? null,
    );

  const cardScale =
    useRef(
      new Animated.Value(1),
    ).current;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');

      try {
        const response =
          await listNearbyCaretakers(
            accessToken,
            {
              serviceType,
              latitude,
              longitude,
            },
          );

        if (!cancelled) {
          setItems(
            response.data.caretakers ??
              [],
          );
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(
            getUserErrorMessage(
              e,
              'We could not load nearby Caretakers. You can still let CareTake match you automatically.',
            ),
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    accessToken,
    latitude,
    longitude,
    serviceType,
  ]);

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

  function focusCaretaker(
    caretaker: NearbyCaretaker,
  ) {
    setFocusedCaretakerId(
      caretaker.caretakerId,
    );

    cardScale.setValue(0.94);

    Animated.spring(cardScale, {
      toValue: 1,
      useNativeDriver: true,
      damping: 15,
      stiffness: 180,
      mass: 0.7,
    }).start();
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.heading}>
        <Text style={styles.title}>
          Nearby Caretakers
        </Text>
        <Text style={styles.subtitle}>
          Available CareTake professionals
          near your care location. Map
          positions are intentionally
          approximate for privacy.
        </Text>
      </View>

      {loading ? (
        <View style={styles.mapSkeleton}>
          <Text style={styles.meta}>
            Finding available Caretakers…
          </Text>
        </View>
      ) : null}

      {!loading &&
      !error &&
      items.length > 0 ? (
        <ApproximateCaretakerMap
          clientLatitude={latitude}
          clientLongitude={longitude}
          caretakers={items}
          focusedCaretakerId={
            focusedCaretakerId
          }
          onCaretakerPress={
            focusCaretaker
          }
        />
      ) : null}

      {error ? (
        <View style={styles.messageCard}>
          <Text style={styles.errorText}>
            {error}
          </Text>
        </View>
      ) : null}

      {!loading &&
      !error &&
      items.length === 0 ? (
        <View style={styles.messageCard}>
          <Text style={styles.name}>
            No nearby Caretakers are
            available right now
          </Text>
          <Text style={styles.meta}>
            CareTake can still search for
            an eligible Caretaker when you
            confirm the booking.
          </Text>
        </View>
      ) : null}

      {focused ? (
        <Animated.View
          style={[
            styles.profileCard,
            {
              transform: [
                {
                  scale: cardScale,
                },
              ],
            },
          ]}
        >
          <View style={styles.profileTop}>
            {focused.profilePhoto ? (
              <Image
                source={{
                  uri:
                    focused.profilePhoto,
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
                  style={styles.avatarText}
                >
                  {focused.firstName
                    .trim()
                    .slice(0, 1)
                    .toUpperCase()}
                </Text>
              </View>
            )}

            <View style={styles.copy}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>
                  {focused.firstName}
                </Text>

                {focused.verificationStatus ===
                'CARETAKE_APPROVED' ? (
                  <View
                    style={styles.verified}
                  >
                    <Text
                      style={
                        styles.verifiedText
                      }
                    >
                      CareTake approved
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.meta}>
                {focused.distanceLabel}
                {' · '}
                {Number(
                  focused.rating ?? 0,
                ).toFixed(1)}{' '}
                ★
                {' · '}
                {focused.totalJobs ?? 0}{' '}
                completed jobs
              </Text>

              {focused.yearsOfExperience !=
              null ? (
                <Text style={styles.meta}>
                  {
                    focused.yearsOfExperience
                  }{' '}
                  years experience
                </Text>
              ) : null}
            </View>
          </View>

          {focused.professionalBio ? (
            <Text
              numberOfLines={3}
              style={styles.bio}
            >
              {focused.professionalBio}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              onSelect(
                focused.caretakerId,
              )
            }
            style={[
              styles.chooseButton,
              selectedCaretakerId ===
                focused.caretakerId &&
                styles.chooseButtonSelected,
            ]}
          >
            <Text
              style={
                styles.chooseButtonText
              }
            >
              {selectedCaretakerId ===
              focused.caretakerId
                ? `${focused.firstName} selected`
                : `Choose ${focused.firstName}`}
            </Text>
          </Pressable>
        </Animated.View>
      ) : (
        <View style={styles.mapHint}>
          <Text style={styles.mapHintTitle}>
            Tap a Caretaker on the map
          </Text>
          <Text style={styles.meta}>
            Their profile preview will
            appear here before you choose
            them.
          </Text>
        </View>
      )}

      <Pressable
        accessibilityRole="radio"
        accessibilityState={{
          checked:
            !selectedCaretakerId,
        }}
        onPress={() => {
          onSelect(null);
          setFocusedCaretakerId(null);
        }}
        style={[
          styles.autoCard,
          !selectedCaretakerId &&
            styles.autoCardSelected,
        ]}
      >
        <View style={styles.autoIcon}>
          <Text style={styles.autoIconText}>
            ✦
          </Text>
        </View>

        <View style={styles.copy}>
          <Text style={styles.name}>
            Let CareTake choose
          </Text>
          <Text style={styles.meta}>
            Recommended if you do not have
            a preference. Matching still
            verifies live eligibility and
            availability.
          </Text>
        </View>

        <Radio
          selected={
            !selectedCaretakerId
          }
        />
      </Pressable>

      {selectedCaretakerId ? (
        <Text style={styles.note}>
          Your selection is a preference,
          not a guarantee. If that
          Caretaker becomes unavailable,
          CareTake can continue matching
          without delaying care.
        </Text>
      ) : null}
    </View>
  );
}

function Radio({
  selected,
}: {
  selected: boolean;
}) {
  return (
    <View
      style={[
        styles.radio,
        selected &&
          styles.radioSelected,
      ]}
    >
      {selected ? (
        <View style={styles.radioDot} />
      ) : null}
    </View>
  );
}

const styles =
  StyleSheet.create({
    wrapper: {
      gap: 14,
    },
    heading: {
      gap: 4,
    },
    title: {
      ...theme.typography.sectionTitle,
      color: theme.colors.text,
    },
    subtitle: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
      maxWidth: 520,
    },
    mapSkeleton: {
      height: 292,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    profileCard: {
      borderRadius: 22,
      padding: 16,
      gap: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },
    profileTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    avatar: {
      width: 62,
      height: 62,
      borderRadius: 31,
    },
    avatarFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },
    avatarText: {
      ...theme.typography.title,
      color: theme.colors.primary,
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 7,
    },
    name: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    meta: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
      marginTop: 2,
    },
    bio: {
      ...theme.typography.body,
      color: theme.colors.text,
    },
    verified: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius:
        theme.radius.pill,
      backgroundColor:
        theme.colors.successSoft,
    },
    verifiedText: {
      ...theme.typography.status,
      color:
        theme.colors.success,
    },
    chooseButton: {
      minHeight: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      backgroundColor:
        theme.colors.primary,
    },
    chooseButtonSelected: {
      backgroundColor:
        theme.colors.success,
    },
    chooseButtonText: {
      ...theme.typography.button,
      color: '#FFFFFF',
    },
    mapHint: {
      padding: 16,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    mapHintTitle: {
      ...theme.typography.cardTitle,
      color: theme.colors.text,
    },
    autoCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
    },
    autoCardSelected: {
      borderColor:
        theme.colors.primary,
      backgroundColor:
        theme.colors.primarySoft,
    },
    autoIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },
    autoIconText: {
      ...theme.typography.title,
      color:
        theme.colors.primary,
    },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor:
        theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioSelected: {
      borderColor:
        theme.colors.primary,
    },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor:
        theme.colors.primary,
    },
    messageCard: {
      padding: 16,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    errorText: {
      ...theme.typography.body,
      color:
        theme.colors.danger,
    },
    note: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
    },
  });
