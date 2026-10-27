// CARETAKE_CANCELLED_CONTRACT_SCHEDULE_GUARD_V1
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

import {
  listCaretakerContracts,
} from '@/lib/caretaker-contracts-api';

import type {
  CaretakerContractSession,
} from '@/lib/caretaker-contracts-api';

import { mobileTheme as theme } from '@/design';
import { getUserErrorMessage } from '@/lib/user-error';

import {
  CareTakeScheduleOverview,
} from '@/components/date/CareTakeScheduleOverview';

type ScheduleContractSession = {
  contractId: string;
  contractStatus: string;
  publicCode: string;
  recipientName: string;
  serviceType: string;
  locationLabel?: string | null;
  session: CaretakerContractSession;
};

export default function CareTakerScheduleScreen() {
  const { session } = useAuth();

  const [assignments, setAssignments] =
    useState<CaretakerAssignment[]>([]);

  const [
    contractSessions,
    setContractSessions,
  ] =
    useState<
      ScheduleContractSession[]
    >([]);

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

      const [
        response,
        contractResponse,
      ] =
        await Promise.all([
          listCaretakerAssignments(
            session.accessToken,
          ),

          listCaretakerContracts(),
        ]);

      setAssignments(
        response.data,
      );

      setContractSessions(
        contractResponse.flatMap(
          contract =>
            contract.sessions.map(
              sessionItem => ({
                contractId:
                  contract.id,

                contractStatus:
                  contract.status,

                publicCode:
                  contract.publicCode,

                recipientName:
                  contract.recipientName,

                serviceType:
                  contract.serviceType,

                locationLabel:
                  contract
                    .serviceLocation
                    ?.label ??
                  contract
                    .serviceLocation
                    ?.address ??
                  contract
                    .serviceLocation
                    ?.addressLine1 ??
                  null,

                session:
                  sessionItem,
              }),
            ),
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
      let active = true;

      setLoading(true);
      void load();

      const timer =
        setInterval(() => {
          if (active) {
            void load();
          }
        }, 10000);

      return () => {
        active = false;
        clearInterval(timer);
      };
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

  const upcomingAssignments =
    assignments
      .filter((assignment) =>
        assignment.status === 'ACTIVE',
      )
      .sort(
        (a, b) =>
          new Date(a.scheduledStartAt).getTime() -
          new Date(b.scheduledStartAt).getTime(),
      );

  const completedAssignments =
    assignments
      .filter((assignment) =>
        assignment.status === 'COMPLETED' ||
        assignment.booking.session?.status === 'COMPLETED' ||
        assignment.booking.session?.status === 'COMPLETED_AUTO',
      )
      .sort(
        (a, b) =>
          new Date(b.scheduledStartAt).getTime() -
          new Date(a.scheduledStartAt).getTime(),
      );

  const terminalContractStatuses =
    new Set([
      'CANCELLED_BY_CLIENT',
      'SERVICE_FAILURE',
      'COMPLETED',
    ]);

  const upcomingContractSessions =
    contractSessions
      .filter(
        item =>
          !item.session.booking &&
          !terminalContractStatuses.has(
            item.contractStatus,
          ) &&
          !terminalContractStatuses.has(
            item.session.status,
          ),
      )
      .sort(
        (a, b) =>
          new Date(
            a.session
              .scheduledStartAt,
          ).getTime() -
          new Date(
            b.session
              .scheduledStartAt,
          ).getTime(),
      );

  const completedContractSessions =
    contractSessions
      .filter(
        item =>
          !item.session.booking &&
          !terminalContractStatuses.has(
            item.contractStatus,
          ) &&
          terminalContractStatuses.has(
            item.session.status,
          ),
      )
      .sort(
        (a, b) =>
          new Date(
            b.session
              .scheduledStartAt,
          ).getTime() -
          new Date(
            a.session
              .scheduledStartAt,
          ).getTime(),
      );

  function ContractSessionCard({
    item,
  }: {
    item:
      ScheduleContractSession;
  }) {
    return (
      <Pressable
        onPress={() =>
          router.push({
            pathname:
              '/(caretaker)/care-contracts/[contractId]/sessions/[sessionId]',

            params: {
              contractId:
                item.contractId,

              sessionId:
                item.session.id,
            },
          } as any)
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
          <View
            style={
              styles.flex
            }
          >
            <Text
              style={
                styles.service
              }
            >
              {serviceLabel(
                item.serviceType,
              )}
            </Text>

            <Text
              style={
                styles.reference
              }
            >
              Contract{' '}
              {
                item.publicCode
              }
            </Text>
          </View>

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
              {item.session.status
                .split(
                  '_',
                )
                .join(
                  ' ',
                )
                .toLowerCase()
                .replace(
                  /^./,
                  c =>
                    c.toUpperCase(),
                )}
            </Text>
          </View>
        </View>

        <View
          style={
            styles.divider
          }
        />

        <Row
          label="Recipient"
          value={
            item.recipientName
          }
        />

        <Row
          label="When"
          value={formatDateTime(
            item.session
              .scheduledStartAt,
          )}
        />

        {item.locationLabel ? (
          <Row
            label="Location"
            value={
              item.locationLabel
            }
          />
        ) : null}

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
            Open contract
          </Text>

          <Text
            style={
              styles.chevron
            }
          >
            ›
          </Text>
        </View>
      </Pressable>
    );
  }

  function AssignmentCard({
    assignment,
    completed = false,
  }: {
    assignment: CaretakerAssignment;
    completed?: boolean;
  }) {
    const booking = assignment.booking;
    const jobSession = booking.session;

    return (
      <Pressable
        key={assignment.id}
        disabled={!jobSession}
        onPress={() => openAssignment(assignment)}
        style={({ pressed }) => [
          styles.card,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.flex}>
            <Text style={styles.service}>
              {serviceLabel(booking.serviceType)}
            </Text>
            <Text style={styles.reference}>
              {booking.publicCode}
            </Text>
          </View>

          <View style={styles.statusPill}>
            <Text style={styles.statusText}>
              {completed
                ? 'Completed'
                : jobSession
                  ? statusLabel(jobSession.status)
                  : 'Confirmed'}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <Row
          label="Client"
          value={[
            booking.client.firstName,
            booking.client.lastName,
          ].filter(Boolean).join(' ')}
        />

        <Row
          label={completed ? 'Care date' : 'When'}
          value={formatDateTime(assignment.scheduledStartAt)}
        />

        <Row
          label="Location"
          value={
            booking.serviceLocation.label ||
            booking.serviceLocation.addressText
          }
        />

        {jobSession ? (
          <View style={styles.openRow}>
            <Text style={styles.openText}>
              {completed ? 'View care history' : 'Open assignment'}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </View>
        ) : (
          <Text style={styles.sessionMissing}>
            Session is being prepared.
          </Text>
        )}
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.screen}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>YOUR WORK</Text>
          <Text style={styles.title}>Activity</Text>
          <Text style={styles.subtitle}>
            Upcoming and completed care
          </Text>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.loadingText}>
              Loading your activity…
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void load()}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {!loading && !error ? (
          <>
            <View style={styles.scheduleSummary}>
              <Text style={styles.scheduleSummaryValue}>
                {upcomingAssignments.length +
                  upcomingContractSessions.length}
              </Text>
              <Text style={styles.scheduleSummaryText}>
                upcoming care item{upcomingAssignments.length +
                  upcomingContractSessions.length === 1 ? '' : 's'}
              </Text>
            </View>

            <CareTakeScheduleOverview
              themeOverride={
                theme
              }
              reduceMotionOverride={
                false
              }
              items={[
                ...upcomingContractSessions.map(
                  item => ({
                    id:
                      'contract:' +
                      item.session.id,

                    scheduledStartAt:
                      item.session
                        .scheduledStartAt,

                    label:
                      serviceLabel(
                        item.serviceType,
                      ),

                    detail:
                      'Contract ' +
                      item.publicCode,

                    status:
                      item.session
                        .status,
                  }),
                ),

                ...upcomingAssignments.map(
                  assignment => ({
                    id:
                      'assignment:' +
                      assignment.id,

                    scheduledStartAt:
                      assignment
                        .scheduledStartAt,

                    label:
                      serviceLabel(
                        assignment
                          .booking
                          .serviceType,
                      ),

                    detail:
                      assignment
                        .booking
                        .publicCode,

                    status:
                      assignment
                        .booking
                        .session
                        ?.status ??
                      assignment.status,
                  }),
                ),
              ]}
              onOpenItem={
                itemId => {
                  if (
                    itemId.startsWith(
                      'contract:',
                    )
                  ) {
                    const sessionId =
                      itemId.slice(
                        'contract:'.length,
                      );

                    const item =
                      upcomingContractSessions.find(
                        candidate =>
                          candidate
                            .session
                            .id ===
                          sessionId,
                      );

                    if (item) {
                      router.push({
                        pathname:
                          '/(caretaker)/care-contracts/[contractId]/sessions/[sessionId]',

                        params: {
                          contractId:
                            item.contractId,

                          sessionId:
                            item.session.id,
                        },
                      } as any);
                    }

                    return;
                  }

                  const assignmentId =
                    itemId.slice(
                      'assignment:'.length,
                    );

                  const assignment =
                    upcomingAssignments.find(
                      candidate =>
                        candidate.id ===
                        assignmentId,
                    );

                  if (
                    assignment
                  ) {
                    openAssignment(
                      assignment,
                    );
                  }
                }
              }
            />

            <Text style={styles.eyebrow}>RECURRING CONTRACT CARE</Text>
            <Text style={styles.title}>Contract schedule</Text>

            {upcomingContractSessions.length ===
            0 ? (
              <View style={styles.empty}>
                <Text style={styles.mark}>◷</Text>
                <Text style={styles.emptyTitle}>
                  No upcoming contract sessions
                </Text>
                <Text style={styles.emptyBody}>
                  Future recurring care sessions will appear here after a contract is activated.
                </Text>
              </View>
            ) : (
              upcomingContractSessions.map(
                item => (
                  <ContractSessionCard
                    key={
                      item.session.id
                    }
                    item={
                      item
                    }
                  />
                ),
              )
            )}

            <View style={{ height: 22 }} />

            <Text style={styles.eyebrow}>UPCOMING ASSIGNMENTS</Text>
            <Text style={styles.title}>What’s ahead</Text>

            {upcomingAssignments.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.mark}>◷</Text>
                <Text style={styles.emptyTitle}>
                  No upcoming care
                </Text>
                <Text style={styles.emptyBody}>
                  Confirmed future assignments will appear here.
                </Text>
              </View>
            ) : (
              upcomingAssignments.map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                />
              ))
            )}

            <View style={{ height: 22 }} />

            <Text style={styles.eyebrow}>CONTRACT CARE HISTORY</Text>
            <Text style={styles.title}>Recurring history</Text>

            {completedContractSessions.length >
            0 ? (
              completedContractSessions.map(
                item => (
                  <ContractSessionCard
                    key={
                      item.session.id
                    }
                    item={
                      item
                    }
                  />
                ),
              )
            ) : (
              <Text style={styles.loadingText}>
                Completed or cancelled contract sessions will appear here.
              </Text>
            )}

            <View style={{ height: 22 }} />

            <Text style={styles.eyebrow}>COMPLETED CARE</Text>
            <Text style={styles.title}>Care history</Text>

            {completedAssignments.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.mark}>✓</Text>
                <Text style={styles.emptyTitle}>
                  No completed care yet
                </Text>
                <Text style={styles.emptyBody}>
                  Finished care assignments will appear here.
                </Text>
              </View>
            ) : (
              completedAssignments.map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                  completed
                />
              ))
            )}
          </>
        ) : null}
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
  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',

      weekday:
        'short',

      month:
        'short',

      day:
        'numeric',

      hour:
        'numeric',

      minute:
        '2-digit',
    },
  ).format(
    new Date(value),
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