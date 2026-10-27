import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { safeBack } from '@/lib/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '@/context/auth-context';
import { NearbyCaretakersMap } from '@/features/caretaker-discovery/NearbyCaretakersMap';
import { CLIENT_SERVICES } from '@/features/client/services';
import { listNearbyCaretakers } from '@/lib/booking-api';
import { getUserErrorMessage } from '@/lib/user-error';
import type {
  NearbyCaretaker,
  ServiceType,
} from '@/types/booking';

export default function NearbyCaretakersScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const params = useLocalSearchParams<{ serviceType?: string }>();
  const { session } = useAuth();

  const initialType = CLIENT_SERVICES.some(
    service => service.type === params.serviceType,
  )
    ? (params.serviceType as ServiceType)
    : undefined;

  const [serviceType, setServiceType] =
    useState<ServiceType | undefined>(initialType);
  const [coordinate, setCoordinate] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [items, setItems] = useState<NearbyCaretaker[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!serviceType || !session?.accessToken) {
        setItems([]);
        return;
      }

      setLoading(true);
      setError('');

      try {
        const permission =
          await Location.requestForegroundPermissionsAsync();

        if (permission.status !== 'granted') {
          throw new Error(
            'Location permission is needed to show nearby Caretakers.',
          );
        }

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        const nextCoordinate = {
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
        };

        const response = await listNearbyCaretakers(
          session.accessToken,
          {
            serviceType,
            ...nextCoordinate,
          },
        );

        if (!cancelled) {
          setCoordinate(nextCoordinate);
          setItems(response.data.caretakers ?? []);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setError(
            getUserErrorMessage(
              e,
              'We could not load nearby Caretakers.',
            ),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [serviceType, session?.accessToken]);

  const selected = useMemo(
    () => items.find(item => item.caretakerId === selectedId),
    [items, selectedId],
  );

  function startWithCaretaker(item: NearbyCaretaker) {
    if (!serviceType) return;

    router.push({
      pathname: '/(client)/care' as any,
      params: {
        serviceType,
        preferredCaretakerId: item.caretakerId,
      },
    });
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.canGoBack()
              ? safeBack('/(client)/care')
              : router.replace('/(client)/home' as any)
          }
          style={styles.back}
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>

        <View style={styles.headerCopy}>
          <Text style={styles.title}>Nearby Caretakers</Text>
          <Text style={styles.subtitle}>
            Live availability around your current location.
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.services}
      >
        {CLIENT_SERVICES.map(service => {
          const active = service.type === serviceType;

          return (
            <Pressable
              key={service.type}
              onPress={() => {
                setSelectedId(undefined);
                setServiceType(service.type);
              }}
              style={[
                styles.serviceChip,
                active && styles.serviceChipActive,
              ]}
            >
              <Text
                style={[
                  styles.serviceText,
                  active && styles.serviceTextActive,
                ]}
              >
                {service.title}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!serviceType ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Choose a care type</Text>
          <Text style={styles.emptyText}>
            We’ll show only Caretakers who are currently eligible for that service.
          </Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={styles.loadingText}>
            Checking nearby availability…
          </Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.error}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {coordinate && serviceType && !loading ? (
        <>
          <View style={styles.mapFrame}>
            <NearbyCaretakersMap
              userCoordinate={coordinate}
              caretakers={items}
              selectedCaretakerId={selectedId}
              onSelectCaretaker={setSelectedId}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cards}
          >
            {items.map(item => (
              <Pressable
                key={item.caretakerId}
                onPress={() => setSelectedId(item.caretakerId)}
                style={[
                  styles.card,
                  selectedId === item.caretakerId &&
                    styles.cardSelected,
                ]}
              >
                {item.profilePhoto ? (
                  <Image
                    source={{ uri: item.profilePhoto }}
                    style={styles.avatar}
                  />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <Text style={styles.avatarText}>
                      {item.firstName.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                )}

                <View style={styles.cardCopy}>
                  <Text style={styles.cardTitle}>{item.firstName}</Text>
                  <Text style={styles.cardMeta}>
                    {item.distanceLabel}
                    {' · '}
                    {item.totalRatings > 0
                      ? `${Number(item.rating).toFixed(1)} ★`
                      : 'New'}
                  </Text>
                  <Text style={styles.verified}>
                    CareTake approved
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>

          {selected ? (
            <View style={styles.actionWrap}>
              <Pressable
                onPress={() => startWithCaretaker(selected)}
                style={styles.primary}
              >
                <Text style={styles.primaryText}>
                  Choose {selected.firstName}
                </Text>
              </Pressable>
              <Text style={styles.preferenceNote}>
                This is a preference. Matching still checks eligibility and availability.
              </Text>
            </View>
          ) : null}

          {!items.length ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                No available Caretakers nearby
              </Text>
              <Text style={styles.emptyText}>
                Try another care type or check again later.
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },

  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
  },

  backText: {
    ...theme.typography.sectionTitle,
    color: theme.colors.text,
  },

  headerCopy: {
    flex: 1,
  },

  title: {
    ...theme.typography.pageTitle,
    color: theme.colors.text,
  },

  subtitle: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },

  services: {
    gap: 8,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },

  serviceChip: {
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: theme.radius.pill,
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  serviceChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },

  serviceText: {
    ...theme.typography.status,
    color: theme.colors.text,
  },

  serviceTextActive: {
    color: theme.colors.textInverse,
  },

  mapFrame: {
    marginTop: 8,
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },

  loading: {
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  loadingText: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
  },

  error: {
    margin: theme.spacing.lg,
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.dangerSoft,
  },

  errorText: {
    ...theme.typography.body,
    color: theme.colors.danger,
  },

  cards: {
    gap: 10,
    padding: theme.spacing.md,
  },

  card: {
    width: 250,
    padding: 12,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  cardSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primarySoft,
  },

  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },

  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceMuted,
  },

  avatarText: {
    ...theme.typography.cardTitle,
    color: theme.colors.primary,
  },

  cardCopy: {
    flex: 1,
  },

  cardTitle: {
    ...theme.typography.cardTitle,
    color: theme.colors.text,
  },

  cardMeta: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },

  verified: {
    ...theme.typography.status,
    color: theme.colors.success,
    marginTop: 3,
  },

  actionWrap: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
  },

  primary: {
    minHeight: 52,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  primaryText: {
    ...theme.typography.button,
    color: theme.colors.textInverse,
  },

  preferenceNote: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 7,
    textAlign: 'center',
  },

  empty: {
    margin: theme.spacing.lg,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surfaceMuted,
  },

  emptyTitle: {
    ...theme.typography.cardTitle,
    color: theme.colors.text,
  },

  emptyText: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
}); }