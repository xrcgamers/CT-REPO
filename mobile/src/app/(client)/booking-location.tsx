import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useBookingDraft } from '@/context/booking-draft-context';
import { listServiceLocations } from '@/lib/booking-api';
import { theme } from '@/lib/theme';
import type { ServiceLocation } from '@/types/booking';

export default function BookingLocationScreen() {
  const { session } = useAuth();
  const { draft, patchDraft } = useBookingDraft();

  const [items, setItems] = useState<ServiceLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.accessToken) return;

    setLoading(true);
    setError(null);

    try {
      const response = await listServiceLocations(
        session.accessToken,
      );

      setItems(response.data);
    } catch {
      setError('We could not load your saved locations.');
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function choose(id: string) {
    patchDraft({
      serviceLocationId: id,

      // A caretaker selected for another location may no
      // longer be appropriate or nearby.
      preferredCaretakerId: undefined,
    });

    router.replace('/(client)/booking-caretaker');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Pressable
          onPress={() => router.replace('/(client)/booking-recipient')}
          style={styles.back}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.step}>LOCATION</Text>

        <Text style={styles.title}>
          Where is care needed?
        </Text>

        <Text style={styles.body}>
          Choose a saved location or add a new one.
        </Text>

        <Pressable
          onPress={() =>
            router.push('/(client)/add-location')
          }
          style={styles.addButton}
        >
          <View style={styles.addIcon}>
            <Text style={styles.addIconText}>+</Text>
          </View>

          <View style={styles.addCopy}>
            <Text style={styles.addTitle}>
              Add a location
            </Text>

            <Text style={styles.addBody}>
              Use your current location and confirm the address.
            </Text>
          </View>

          <Text style={styles.arrow}>›</Text>
        </Pressable>

        {loading ? (
          <ActivityIndicator
            style={styles.loader}
            color={theme.colors.primary}
          />
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{error}</Text>

            <Pressable onPress={load}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              No saved locations yet
            </Text>

            <Text style={styles.emptyBody}>
              Add the address where you need the service.
            </Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => choose(item.id)}
              style={[
                styles.card,
                draft.serviceLocationId === item.id &&
                  styles.selected,
              ]}
            >
              <View style={styles.pin}>
                <Text style={styles.pinText}>⌖</Text>
              </View>

              <View style={styles.copy}>
                <Text style={styles.name}>
                  {item.label || item.addressText}
                </Text>

                {item.label ? (
                  <Text style={styles.address}>
                    {item.addressText}
                  </Text>
                ) : null}

                <Text style={styles.meta}>
                  {[item.city, item.district, item.country]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>

              <Text style={styles.arrow}>›</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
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
    paddingBottom: 34,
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
    marginTop: 20,
    color: theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.7,
  },
  title: {
    marginTop: 9,
    color: theme.colors.white,
    fontSize: 29,
    fontWeight: '800',
  },
  body: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 14,
  },
  addButton: {
    marginTop: 22,
    minHeight: 82,
    padding: 13,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(35,169,189,0.08)',
    borderWidth: 1,
    borderColor: theme.colors.primaryDark,
  },
  addIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  addIconText: {
    color: theme.colors.midnight,
    fontSize: 26,
    fontWeight: '600',
  },
  addCopy: {
    flex: 1,
    marginLeft: 13,
  },
  addTitle: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  addBody: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  loader: {
    marginTop: 34,
  },
  list: {
    marginTop: 18,
    gap: 10,
  },
  card: {
    minHeight: 88,
    padding: 13,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  selected: {
    borderColor: theme.colors.primary,
  },
  pin: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(35,169,189,0.12)',
  },
  pinText: {
    color: theme.colors.primaryLight,
    fontSize: 21,
    fontWeight: '900',
  },
  copy: {
    flex: 1,
    marginLeft: 13,
  },
  name: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  address: {
    marginTop: 3,
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  meta: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 11,
  },
  arrow: {
    color: theme.colors.primaryLight,
    fontSize: 26,
  },
  empty: {
    marginTop: 20,
    padding: 18,
    borderRadius: 18,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  emptyTitle: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyBody: {
    marginTop: 7,
    color: theme.colors.muted,
    lineHeight: 19,
    fontSize: 12,
  },
  errorBox: {
    marginTop: 20,
    padding: 15,
    borderRadius: 15,
    backgroundColor: 'rgba(231,76,60,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(231,76,60,0.4)',
  },
  error: {
    color: '#FF9C91',
    fontSize: 12,
  },
  retry: {
    marginTop: 10,
    color: theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '800',
  },
});