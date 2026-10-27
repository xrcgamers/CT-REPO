import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  useCallback,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  router,
  useFocusEffect,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  listMyComplaints,
  listMyIncidents,
  type ComplaintSummary,
  type IncidentSummary,
} from '@/lib/safety-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

type Item =
  | {
      kind: 'COMPLAINT';
      id: string;
      title: string;
      detail: string;
      status: string;
      createdAt: string;
      publicCode?: string;
    }
  | {
      kind: 'INCIDENT';
      id: string;
      title: string;
      detail: string;
      status: string;
      createdAt: string;
      publicCode?: string;
    };

function normalizeComplaint(
  item: ComplaintSummary,
): Item {
  return {
    kind: 'COMPLAINT',
    id: item.id,
    title: item.subject,
    detail: item.description,
    status: item.status,
    createdAt: item.createdAt,
    publicCode: item.publicCode,
  };
}

function normalizeIncident(
  item: IncidentSummary,
): Item {
  return {
    kind: 'INCIDENT',
    id: item.id,
    title: item.type
      .replaceAll('_', ' ')
      .toLowerCase()
      .replace(/^./, value =>
        value.toUpperCase(),
      ),
    detail: item.description,
    status: item.status,
    createdAt: item.createdAt,
    publicCode: item.publicCode,
  };
}

export default function SafetyScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const [items, setItems] =
    useState<Item[]>([]);
  const [loading, setLoading] =
    useState(true);
  const [error, setError] =
    useState('');

  const load =
    useCallback(async () => {
      setLoading(true);
      setError('');

      try {
        const [
          complaints,
          incidents,
        ] = await Promise.all([
          listMyComplaints(),
          listMyIncidents(),
        ]);

        setItems(
          [
            ...(complaints.data ?? [])
              .map(
                normalizeComplaint,
              ),
            ...(incidents.data ?? [])
              .map(
                normalizeIncident,
              ),
          ].sort(
            (a, b) =>
              new Date(
                b.createdAt,
              ).getTime() -
              new Date(
                a.createdAt,
              ).getTime(),
          ),
        );
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not load your safety reports. Please try again.',
          ),
        );
      } finally {
        setLoading(false);
      }
    }, []);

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
      <Pressable
        onPress={() => router.replace('/(client)/account' as any)}
        style={styles.backButton}
      >
        <Text style={styles.back}>
          ‹ Back
        </Text>
      </Pressable>

      <Text style={styles.eyebrow}>
        TRUST & SAFETY
      </Text>

      <Text style={styles.title}>
        Safety Center
      </Text>

      <Text style={styles.subtitle}>
        Review reports you have submitted
        to CareTake. For an active care
        problem, open that booking from
        the Care tab and use Safety &
        Support.
      </Text>

      <View style={styles.notice}>
        <Text
          style={styles.noticeTitle}
        >
          Emergency situations
        </Text>

        <Text style={styles.noticeText}>
          CareTake is not an emergency
          service. If someone is in
          immediate danger or requires
          urgent medical attention,
          contact the appropriate local
          emergency service first.
        </Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text
          style={styles.sectionTitle}
        >
          Your reports
        </Text>

        <Pressable
          onPress={() =>
            void load()
          }
          disabled={loading}
        >
          <Text
            style={styles.refresh}
          >
            Refresh
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator
          color={theme.colors.primary}
          style={styles.loader}
        />
      ) : null}

      {error ? (
        <View style={styles.errorCard}>
          <Text style={styles.error}>
            {error}
          </Text>
        </View>
      ) : null}

      {!loading &&
      !error &&
      items.length === 0 ? (
        <View style={styles.empty}>
          <Text
            style={styles.emptyTitle}
          >
            No safety reports
          </Text>

          <Text
            style={styles.emptyText}
          >
            Reports you submit from an
            active or completed care
            session will appear here.
          </Text>
        </View>
      ) : null}

      {items.map(item => (
        <View
          key={`${item.kind}:${item.id}`}
          style={styles.card}
        >
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text
                style={styles.kind}
              >
                {item.kind ===
                'COMPLAINT'
                  ? 'PROBLEM REPORT'
                  : 'SAFETY INCIDENT'}
              </Text>

              <Text
                style={styles.cardTitle}
              >
                {item.title}
              </Text>
            </View>

            <View
              style={styles.statusPill}
            >
              <Text
                style={styles.status}
              >
                {item.status.replaceAll(
                  '_',
                  ' ',
                )}
              </Text>
            </View>
          </View>

          <Text
            numberOfLines={3}
            style={styles.detail}
          >
            {item.detail}
          </Text>

          <Text style={styles.meta}>
            {item.publicCode
              ? `${item.publicCode} · `
              : ''}
            {new Date(
              item.createdAt,
            ).toLocaleString()}
          </Text>
        </View>
      ))}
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
      padding: 20,
      paddingBottom: 80,
    },

    backButton: {
      alignSelf: 'flex-start',
      minHeight:
        theme.touch.minimum,
      justifyContent: 'center',
    },

    back: {
      ...theme.typography.button,
      color: theme.colors.primary,
    },

    eyebrow: {
      ...theme.typography.label,
      color: theme.colors.primary,
      marginTop: 8,
    },

    title: {
      ...theme.typography.titleLarge,
      color: theme.colors.text,
      marginTop: 4,
    },

    subtitle: {
      ...theme.typography.body,
      color:
        theme.colors.textSecondary,
      marginTop: 6,
      marginBottom: 18,
    },

    notice: {
      padding: 16,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.warningSoft,
      marginBottom: 22,
    },

    noticeTitle: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    noticeText: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 5,
    },

    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
      marginBottom: 10,
    },

    sectionTitle: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    refresh: {
      ...theme.typography.button,
      color: theme.colors.primary,
    },

    loader: {
      marginVertical: 24,
    },

    card: {
      padding: 16,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      marginBottom: 10,
    },

    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },

    flex: {
      flex: 1,
    },

    kind: {
      ...theme.typography.label,
      color: theme.colors.primary,
    },

    cardTitle: {
      ...theme.typography.headline,
      color: theme.colors.text,
      marginTop: 3,
    },

    detail: {
      ...theme.typography.body,
      color:
        theme.colors.textSecondary,
      marginTop: 8,
    },

    meta: {
      ...theme.typography.caption,
      color:
        theme.colors.textTertiary,
      marginTop: 9,
    },

    statusPill: {
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius:
        theme.radius.pill,
      backgroundColor:
        theme.colors.primarySoft,
    },

    status: {
      ...theme.typography.label,
      color: theme.colors.primary,
    },

    empty: {
      padding: 26,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      alignItems: 'center',
    },

    emptyTitle: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    emptyText: {
      ...theme.typography.body,
      color:
        theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 5,
    },

    errorCard: {
      padding: 15,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.dangerSoft,
    },

    error: {
      ...theme.typography.body,
      color: theme.colors.danger,
    },
  }); }