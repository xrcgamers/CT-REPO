import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  useCallback,
  useState,
} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useFocusEffect,
} from 'expo-router';

import {
  useAuth,
} from '@/context/auth-context';
import {
  listServiceLocations,
} from '@/lib/booking-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';
import type {
  ServiceLocation,
} from '@/types/booking';

export default function LocationsScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { session } = useAuth();
  const [items, setItems] =
    useState<ServiceLocation[]>([]);
  const [loading, setLoading] =
    useState(true);
  const [error, setError] =
    useState('');

  const load =
    useCallback(async () => {
      if (!session?.accessToken) {
        return;
      }

      setLoading(true);
      setError('');

      try {
        const response =
          await listServiceLocations(
            session.accessToken,
          );
        setItems(
          response.data ?? [],
        );
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not load your saved locations.',
          ),
        );
      } finally {
        setLoading(false);
      }
    }, [session?.accessToken]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={
        styles.content
      }
    >
      <Text style={styles.eyebrow}>
        ACCOUNT
      </Text>
      <Text style={styles.title}>
        Saved locations
      </Text>
      <Text style={styles.subtitle}>
        Places you have used for
        care. You can choose them
        again when booking.
      </Text>

      {loading ? (
        <ActivityIndicator
          color={theme.colors.primary}
          style={styles.loading}
        />
      ) : null}

      {error ? (
        <Text style={styles.error}>
          {error}
        </Text>
      ) : null}

      <View style={styles.list}>
        {items.map(item => (
          <View
            key={item.id}
            style={styles.card}
          >
            <Text style={styles.name}>
              {item.label ??
                'Care location'}
            </Text>
            <Text style={styles.address}>
              {item.addressText}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor:
      theme.colors.background,
  },
  content: {
    padding: theme.spacing.lg,
    paddingTop: theme.spacing.xl,
    paddingBottom: 80,
  },
  eyebrow: {
    ...theme.typography.label,
    color: theme.colors.primary,
  },
  title: {
    ...theme.typography.titleLarge,
    color: theme.colors.text,
    marginTop: theme.spacing.xs,
  },
  subtitle: {
    ...theme.typography.body,
    color:
      theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
  loading: {
    marginTop: theme.spacing.lg,
  },
  error: {
    ...theme.typography.body,
    color: theme.colors.danger,
    marginTop: theme.spacing.lg,
  },
  list: {
    marginTop: theme.spacing.xl,
    gap: theme.spacing.sm,
  },
  card: {
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.surface,
  },
  name: {
    ...theme.typography.headline,
    color: theme.colors.text,
  },
  address: {
    ...theme.typography.body,
    color:
      theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
}); }