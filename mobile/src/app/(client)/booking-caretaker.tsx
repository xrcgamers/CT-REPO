import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useBookingDraft } from '@/context/booking-draft-context';
import {
  listNearbyCaretakers,
  listServiceLocations,
} from '@/lib/booking-api';
import { theme } from '@/lib/theme';

import type {
  NearbyCaretaker,
  ServiceLocation,
} from '@/types/booking';

export default function BookingCaretakerScreen() {
  const { session } = useAuth();
  const { draft, patchDraft } = useBookingDraft();

  const [caretakers, setCaretakers] = useState<NearbyCaretaker[]>([]);
  const [locations, setLocations] = useState<ServiceLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedCaretakerId = draft.preferredCaretakerId;

  const serviceLocation = useMemo(
    () =>
      locations.find(
        (location) => location.id === draft.serviceLocationId,
      ),
    [locations, draft.serviceLocationId],
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (
        !session?.accessToken ||
        !draft.serviceType ||
        !draft.serviceLocationId
      ) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const locationResponse =
          await listServiceLocations(session.accessToken);

        if (cancelled) return;

        setLocations(locationResponse.data);

        const location = locationResponse.data.find(
          (item) => item.id === draft.serviceLocationId,
        );

        if (!location) {
          throw new Error(
            'We could not find the selected care location.',
          );
        }

        const nearbyResponse =
          await listNearbyCaretakers(session.accessToken, {
            serviceType: draft.serviceType,
            latitude: Number(location.latitude),
            longitude: Number(location.longitude),
          });

        if (cancelled) return;

        setCaretakers(nearbyResponse.data.caretakers);
      } catch (e: any) {
        if (!cancelled) {
          setError(
            e?.message ||
              'We could not load nearby caretakers.',
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [
    session?.accessToken,
    draft.serviceType,
    draft.serviceLocationId,
  ]);

  function chooseAutomatic() {
    patchDraft({
      preferredCaretakerId: undefined,
    });

    router.replace('/(client)/booking-details');
  }

  function chooseCaretaker(caretakerId: string) {
    patchDraft({
      preferredCaretakerId: caretakerId,
    });

    router.replace('/(client)/booking-details');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Pressable
          onPress={() => router.replace('/(client)/booking-location')}
          style={styles.back}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.step}>CHOOSE YOUR CARETAKER</Text>

        <Text style={styles.title}>
          Who would you like?
        </Text>

        <Text style={styles.body}>
          Choose someone nearby, or let Caretake find the
          best available caretaker for you.
        </Text>

        {serviceLocation ? (
          <Text style={styles.locationText}>
            Near {serviceLocation.label || serviceLocation.addressText}
          </Text>
        ) : null}

        <Pressable
          onPress={chooseAutomatic}
          style={[
            styles.matchCard,
            !selectedCaretakerId && styles.selectedCard,
          ]}
        >
          <View style={styles.matchBadge}>
            <Text style={styles.matchBadgeText}>RECOMMENDED</Text>
          </View>

          <Text style={styles.matchTitle}>Match for me</Text>

          <Text style={styles.matchBody}>
            We'll find the best available caretaker nearby.
          </Text>

          <Text style={styles.chooseText}>Continue →</Text>
        </Pressable>

        <Text style={styles.sectionTitle}>
          Nearby caretakers
        </Text>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.loadingText}>
              Finding available caretakers…
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}

        {!loading && !error && caretakers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              No nearby caretakers right now
            </Text>

            <Text style={styles.emptyBody}>
              You can still choose “Match for me” and Caretake
              will continue looking for an available caretaker.
            </Text>
          </View>
        ) : null}

        {caretakers.map((caretaker) => {
          const selected =
            selectedCaretakerId === caretaker.caretakerId;

          return (
            <View
              key={caretaker.caretakerId}
              style={[
                styles.caretakerCard,
                selected && styles.selectedCard,
              ]}
            >
              <View style={styles.caretakerTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {caretaker.firstName
                      ?.trim()
                      .charAt(0)
                      .toUpperCase() || 'C'}
                  </Text>
                </View>

                <View style={styles.caretakerInfo}>
                  <Text style={styles.caretakerName}>
                    {caretaker.firstName}
                  </Text>

                  <Text style={styles.caretakerMeta}>
                    {caretaker.distanceLabel}
                  </Text>
                </View>
              </View>

              <View style={styles.stats}>
                <Stat
                  label="Rating"
                  value={
                    caretaker.totalRatings > 0
                      ? `${Number(caretaker.rating).toFixed(1)} ★`
                      : 'New'
                  }
                />

                <Stat
                  label="Jobs"
                  value={String(caretaker.totalJobs)}
                />

                <Stat
                  label="Experience"
                  value={
                    caretaker.yearsOfExperience
                      ? `${caretaker.yearsOfExperience} yr${
                          caretaker.yearsOfExperience === 1
                            ? ''
                            : 's'
                        }`
                      : '—'
                  }
                />
              </View>

              {caretaker.professionalBio ? (
                <Text
                  numberOfLines={3}
                  style={styles.bio}
                >
                  {caretaker.professionalBio}
                </Text>
              ) : null}

              <Pressable
                onPress={() =>
                  chooseCaretaker(caretaker.caretakerId)
                }
                style={styles.chooseButton}
              >
                <Text style={styles.chooseButtonText}>
                  Choose {caretaker.firstName}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.midnight,
  },
  screen: {
    flexGrow: 1,
    padding: 22,
    paddingBottom: 40,
  },
  back: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  backText: {
    color: theme.colors.primaryLight,
    fontSize: 15,
    fontWeight: '700',
  },
  step: {
    marginTop: 18,
    color: theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.7,
  },
  title: {
    marginTop: 8,
    color: theme.colors.white,
    fontSize: 29,
    fontWeight: '800',
  },
  body: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  locationText: {
    marginTop: 10,
    color: theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '700',
  },
  matchCard: {
    marginTop: 24,
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.onyx,
  },
  selectedCard: {
    borderColor: theme.colors.primary,
  },
  matchBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(35,169,189,.15)',
  },
  matchBadgeText: {
    color: theme.colors.primaryLight,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  matchTitle: {
    marginTop: 13,
    color: theme.colors.white,
    fontSize: 20,
    fontWeight: '800',
  },
  matchBody: {
    marginTop: 6,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  chooseText: {
    marginTop: 15,
    color: theme.colors.primaryLight,
    fontSize: 13,
    fontWeight: '800',
  },
  sectionTitle: {
    marginTop: 30,
    marginBottom: 12,
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  loading: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: theme.colors.muted,
    fontSize: 13,
  },
  errorBox: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(231,76,60,.45)',
    backgroundColor: 'rgba(231,76,60,.08)',
  },
  error: {
    color: '#FF9C91',
    fontSize: 12,
    lineHeight: 18,
  },
  emptyCard: {
    padding: 18,
    borderRadius: 18,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  emptyTitle: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyBody: {
    marginTop: 6,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  caretakerCard: {
    marginBottom: 13,
    padding: 17,
    borderRadius: 20,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  caretakerTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(35,169,189,.14)',
  },
  avatarText: {
    color: theme.colors.primaryLight,
    fontSize: 18,
    fontWeight: '900',
  },
  caretakerInfo: {
    flex: 1,
    marginLeft: 13,
  },
  caretakerName: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  caretakerMeta: {
    marginTop: 3,
    color: theme.colors.muted,
    fontSize: 12,
  },
  stats: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 8,
  },
  stat: {
    flex: 1,
  },
  statValue: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  statLabel: {
    marginTop: 3,
    color: theme.colors.muted,
    fontSize: 10,
  },
  bio: {
    marginTop: 14,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  chooseButton: {
    marginTop: 16,
    minHeight: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  chooseButtonText: {
    color: theme.colors.midnight,
    fontSize: 13,
    fontWeight: '900',
  },
});