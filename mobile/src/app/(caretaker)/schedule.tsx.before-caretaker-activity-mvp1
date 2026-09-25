import { typography as careTypography } from '@/design/typography';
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

import { SafeAreaView } from
  'react-native-safe-area-context';

import { useAuth } from
  '@/context/auth-context';

import {
  listCaretakerAssignments,
  type CaretakerAssignment,
} from '@/lib/caretaker-api';

import { mobileTheme as theme } from '@/design';
import { getUserErrorMessage } from '@/lib/user-error';

export default function CareTakerScheduleScreen() {
  const { session } = useAuth();

  const [assignments, setAssignments] =
    useState<CaretakerAssignment[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.accessToken) {
      setLoading(false);
      return;
    }

    try {
      setError(null);

      const response =
        await listCaretakerAssignments(
          session.accessToken,
        );

      setAssignments(
        response.data
          .filter(assignment => assignment.status === 'ACTIVE')
          .sort(
            (a, b) =>
              new Date(a.scheduledStartAt).getTime() -
              new Date(b.scheduledStartAt).getTime(),
          ),
      );
    } catch (e: any) {
      setError(
        getUserErrorMessage(
          e,
          'We could not load your schedule. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  function openAssignment(
    assignment: CaretakerAssignment,
  ) {
    const sessionId =
      assignment.booking.session?.id;

    if (!sessionId) {
      return;
    }

    router.push({
      pathname:
        '/(caretaker)/active',
      params: {
        sessionId,
      },
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.screen}
      >
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>YOUR WORK</Text>
          <Text style={styles.title}>Schedule</Text>
          <Text style={styles.subtitle}>
            Confirmed and upcoming care assignments
          </Text>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator
              color={theme.colors.primary}
            />

            <Text style={styles.loadingText}>
              Loading your schedule…
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>
              {error}
            </Text>

            <Pressable
              onPress={() => void load()}
            >
              <Text style={styles.retry}>
                Try again
              </Text>
            </Pressable>
          </View>
        ) : null}

        {!loading &&
        !error &&
        assignments.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.mark}>
              ◷
            </Text>

            <Text style={styles.emptyTitle}>
              Your schedule is clear
            </Text>

            <Text style={styles.emptyBody}>
              Confirmed assignments and
              contract sessions will appear
              here.
            </Text>
          </View>
        ) : null}

        {!loading && !error && assignments.length > 0 ? (
          <View style={styles.scheduleSummary}>
            <Text style={styles.scheduleSummaryValue}>{assignments.length}</Text>
            <Text style={styles.scheduleSummaryText}>
              confirmed assignment{assignments.length === 1 ? '' : 's'}
            </Text>
          </View>
        ) : null}

        {assignments.map(
          (assignment) => {
            const booking =
              assignment.booking;

            const jobSession =
              booking.session;

            return (
              <Pressable
                key={assignment.id}
                disabled={!jobSession}
                onPress={() =>
                  openAssignment(
                    assignment,
                  )
                }
                style={({ pressed }) => [
                  styles.card,
                  pressed &&
                    styles.pressed,
                ]}
              >
                <View
                  style={
                    styles.cardHeader
                  }
                >
                  <View style={styles.flex}>
                    <Text
                      style={
                        styles.service
                      }
                    >
                      {serviceLabel(
                        booking.serviceType,
                      )}
                    </Text>

                    <Text
                      style={
                        styles.reference
                      }
                    >
                      {booking.publicCode}
                    </Text>
                  </View>

                  {jobSession ? (
                    <View
                      style={
                        styles.statusPill
                      }
                    >
                      <Text
                        style={
                          styles.statusText
                        }
                      >
                        {statusLabel(
                          jobSession.status,
                        )}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View
                  style={styles.divider}
                />

                <Row
                  label="Client"
                  value={[
                    booking.client
                      .firstName,

                    booking.client
                      .lastName,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                />

                <Row
                  label="When"
                  value={formatDateTime(
                    assignment
                      .scheduledStartAt,
                  )}
                />

                <Row
                  label="Location"
                  value={
                    booking
                      .serviceLocation
                      .label ||
                    booking
                      .serviceLocation
                      .addressText
                  }
                />

                {jobSession ? (
                  <View
                    style={
                      styles.openRow
                    }
                  >
                    <Text
                      style={
                        styles.openText
                      }
                    >
                      Open assignment
                    </Text>

                    <Text
                      style={
                        styles.chevron
                      }
                    >
                      ›
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={
                      styles.sessionMissing
                    }
                  >
                    Session is being
                    prepared.
                  </Text>
                )}
              </Pressable>
            );
          },
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>
        {label}
      </Text>

      <Text style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

function serviceLabel(
  serviceType: string,
) {
  switch (serviceType) {
    case 'BABY_CARE':
      return 'Baby Care';

    case 'ELDERLY_CARE':
      return 'Elderly Care';

    case 'SPECIAL_NEEDS_CARE':
      return 'Special Needs Care';

    case 'HOME_CARE':
      return 'Home Care';

    default:
      return 'Care';
  }
}

function statusLabel(
  status: string,
) {
  switch (status) {
    case 'UPCOMING':
      return 'Upcoming';

    case 'CT_EN_ROUTE':
      return 'On my way';

    case 'CT_ARRIVED':
      return 'Arrived';

    case 'IN_PROGRESS':
      return 'In progress';

    case 'COMPLETION_REQUESTED':
      return 'Finishing';

    default:
      return status;
  }
}

function formatDateTime(
  value: string,
) {
  return new Date(value).toLocaleString(
    [],
    {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    },
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    ...theme.typography.label,
    color: theme.colors.primary,
  },
  safe: {
    flex: 1,
    backgroundColor:
      theme.colors.background,
  },

  screen: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 80,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 20,
  },
  headerCopy: {
    flex: 1,
  },
  backButton: {
    minHeight: 38,
    paddingHorizontal: 11,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },
  backButtonText: {
    ...careTypography.button,
    color: theme.colors.primary,
  },
  scheduleSummary: {
    marginBottom: 14,
    padding: 14,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    backgroundColor: theme.colors.primarySoft,
  },
  scheduleSummaryValue: {
    ...careTypography.body,
    color: theme.colors.primary,
  },
  scheduleSummaryText: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
  },

  title: {
    ...careTypography.headline,
    color: theme.colors.text,
  },

  subtitle: {
    ...careTypography.headline,
    marginTop: 5,
    marginBottom: 0,
    color: theme.colors.textSecondary,
  },

  center: {
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    ...careTypography.body,
    marginTop: 10,
    color: theme.colors.textSecondary,
  },

  errorBox: {
    padding: 15,
    borderRadius: 16,
    backgroundColor:
      theme.colors.dangerSoft,
    borderWidth: 1,
    borderColor:
      theme.colors.danger,
  },

  errorText: {
    ...careTypography.body,
    color: theme.colors.danger,
  },

  retry: {
    ...careTypography.button,
    marginTop: 9,
    color:
      theme.colors.primary,
  },

  empty: {
    minHeight: 420,
    alignItems: 'center',
    justifyContent: 'center',
  },

  mark: {
    ...careTypography.body,
    color:
      theme.colors.primary,
  },

  emptyTitle: {
    ...careTypography.headline,
    marginTop: 16,
    color: theme.colors.text,
  },

  emptyBody: {
    ...careTypography.body,
    marginTop: 8,
    maxWidth: 300,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },

  card: {
    marginBottom: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  flex: {
    flex: 1,
  },

  service: {
    ...careTypography.headline,
    color: theme.colors.text,
  },

  reference: {
    ...careTypography.body,
    marginTop: 4,
    color: theme.colors.textSecondary,
  },

  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor:
      theme.colors.primarySoft,
  },

  statusText: {
    ...careTypography.label,
    color:
      theme.colors.primary,
  },

  divider: {
    marginVertical: 15,
    height:
      StyleSheet.hairlineWidth,
    backgroundColor:
      theme.colors.divider,
  },

  row: {
    flexDirection: 'row',
    marginBottom: 10,
  },

  rowLabel: {
    ...careTypography.label,
    width: 70,
    color: theme.colors.textSecondary,
  },

  rowValue: {
    ...careTypography.body,
    flex: 1,
    color:
      theme.colors.textSecondary,
  },

  openRow: {
    marginTop: 8,
    paddingTop: 13,
    borderTopWidth:
      StyleSheet.hairlineWidth,
    borderTopColor:
      theme.colors.divider,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
  },

  openText: {
    ...careTypography.body,
    color:
      theme.colors.primary,
  },

  chevron: {
    ...careTypography.body,
    color:
      theme.colors.primary,
  },

  sessionMissing: {
    ...careTypography.body,
    marginTop: 8,
    color: theme.colors.warning,
  },

  pressed: {
    opacity: 0.82,
    transform: [
      {
        scale: 0.99,
      },
    ],
  },
});