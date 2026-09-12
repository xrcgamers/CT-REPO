import {
  useCallback,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';

import { mobileTheme as theme } from '@/design';
import {
  favouriteCaretaker,
  getCareAgain,
  removeFavouriteCaretaker,
  type CareAgainSuggestion,
} from '@/lib/retention-api';

type Props = {
  onBookAgain(item: CareAgainSuggestion): void;
};

export function CareAgainSection({
  onBookAgain,
}: Props) {
  const [items, setItems] = useState<CareAgainSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const response = await getCareAgain();
      setItems(response.data ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function toggleFavourite(item: CareAgainSuggestion) {
    setBusyId(item.caretaker.id);

    try {
      if (item.favourite) {
        await removeFavouriteCaretaker(item.caretaker.id);
      } else {
        await favouriteCaretaker(item.caretaker.id);
      }

      setItems(current =>
        current.map(candidate =>
          candidate.caretaker.id === item.caretaker.id
            ? { ...candidate, favourite: !candidate.favourite }
            : candidate,
        ),
      );
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  if (!items.length) return null;

  return (
    <View>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Care again</Text>
          <Text style={styles.subtitle}>
            People you’ve trusted before.
          </Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {items.slice(0, 4).map(item => (
          <View key={item.caretaker.id} style={styles.card}>
            <View style={styles.topRow}>
              {item.caretaker.profilePhoto ? (
                <Image
                  source={{ uri: item.caretaker.profilePhoto }}
                  style={styles.avatar}
                />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarText}>
                    {item.caretaker.firstName.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
              )}

              <Pressable
                accessibilityRole="button"
                disabled={busyId === item.caretaker.id}
                onPress={() => void toggleFavourite(item)}
                style={styles.favouriteButton}
              >
                <Text
                  style={[
                    styles.heart,
                    item.favourite && styles.heartActive,
                  ]}
                >
                  {item.favourite ? '♥' : '♡'}
                </Text>
              </Pressable>
            </View>

            <Text numberOfLines={1} style={styles.name}>
              {item.caretaker.firstName}
            </Text>

            <Text style={styles.verified}>CareTake approved</Text>

            <Text numberOfLines={1} style={styles.meta}>
              {item.serviceType.replaceAll('_', ' ')}
              {' · '}
              {item.caretaker.totalJobs > 0
                ? `${item.caretaker.totalJobs} jobs`
                : 'New'}
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => onBookAgain(item)}
              style={styles.bookButton}
            >
              <Text style={styles.bookText}>Book again</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: 10,
  },

  title: {
    ...theme.typography.sectionTitle,
    color: theme.colors.text,
  },

  subtitle: {
    ...theme.typography.secondary,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },

  loading: {
    minHeight: 60,
    justifyContent: 'center',
  },

  row: {
    gap: 10,
    paddingRight: 16,
  },

  card: {
    width: 176,
    padding: 12,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },

  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },

  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },

  avatarText: {
    ...theme.typography.cardTitle,
    color: theme.colors.primary,
  },

  favouriteButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },

  heart: {
    ...theme.typography.sectionTitle,
    color: theme.colors.textTertiary,
  },

  heartActive: {
    color: theme.colors.danger,
  },

  name: {
    ...theme.typography.cardTitle,
    color: theme.colors.text,
    marginTop: 9,
  },

  verified: {
    ...theme.typography.status,
    color: theme.colors.success,
    marginTop: 3,
  },

  meta: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 5,
  },

  bookButton: {
    minHeight: 40,
    borderRadius: theme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
    marginTop: 11,
  },

  bookText: {
    ...theme.typography.button,
    color: theme.colors.primary,
  },
});
