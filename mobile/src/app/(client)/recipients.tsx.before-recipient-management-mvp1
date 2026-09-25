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
  mobileTheme as theme,
} from '@/design';
import {
  listCareRecipients,
} from '@/lib/booking-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';
import type {
  CareRecipient,
} from '@/types/booking';

export default function RecipientsScreen() {
  const { session } = useAuth();

  const [items, setItems] =
    useState<CareRecipient[]>([]);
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
          await listCareRecipients(
            session.accessToken,
          );

        setItems(
          response.data ?? [],
        );
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not load your care recipients.',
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
        Care recipients
      </Text>
      <Text style={styles.subtitle}>
        People you regularly
        arrange care for.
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
            <View style={styles.avatar}>
              <Text
                style={styles.initial}
              >
                {item.firstName
                  .slice(0, 1)
                  .toUpperCase()}
              </Text>
            </View>

            <View style={styles.copy}>
              <Text
                style={styles.name}
              >
                {[
                  item.firstName,
                  item.lastName,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </Text>

              <Text
                style={styles.meta}
              >
                {item.relationship ??
                  'Care recipient'}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor:
      theme.colors.background,
  },
  content: {
    padding:
      theme.spacing.lg,
    paddingTop:
      theme.spacing.xl,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.surface,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primarySoft,
  },
  initial: {
    ...theme.typography.headline,
    color: theme.colors.primary,
  },
  copy: {
    flex: 1,
  },
  name: {
    ...theme.typography.headline,
    color: theme.colors.text,
  },
  meta: {
    ...theme.typography.caption,
    color:
      theme.colors.textSecondary,
    marginTop: 2,
  },
});
