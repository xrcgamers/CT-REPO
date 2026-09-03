import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';

import * as Location from 'expo-location';

import { SafeAreaView } from
  'react-native-safe-area-context';

import { useAuth } from
  '@/context/auth-context';

import {
  listCaretakerAssignments,
  type CaretakerAssignment,
} from '@/lib/caretaker-api';

import {
  completeSessionActivity,
  getSession,
  markSessionArrived,
  markSessionEnRoute,
  requestSessionFinish,
  startSessionActivity,
  verifySessionPin,
  type MobileSession,
} from '@/lib/session-api';

import { theme } from '@/lib/theme';

const ACTIVE_STATUSES = [
  'UPCOMING',
  'CT_EN_ROUTE',
  'CT_ARRIVED',
  'IN_PROGRESS',
  'COMPLETION_REQUESTED',
];

export default function CaretakerActiveScreen() {
  const { session: authSession } =
    useAuth();

  const params =
    useLocalSearchParams<{
      sessionId?: string;
    }>();

  const [liveSession, setLiveSession] =
    useState<MobileSession | null>(
      null,
    );

  const [
    activeAssignment,
    setActiveAssignment,
  ] = useState<CaretakerAssignment | null>(
    null,
  );

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [pin, setPin] =
    useState('');

  const [, setClock] =
    useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(Date.now());
    }, 1000);

    return () =>
      clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    if (!authSession?.accessToken) {
      setLoading(false);
      return;
    }

    try {
      setError(null);

      const assignments =
        await listCaretakerAssignments(
          authSession.accessToken,
        );

      let sessionId =
        params.sessionId;

      /*
       * Always resolve the authenticated CT's
       * assignment as well as the session.
       * The assignment endpoint is the trusted
       * source for exact destination + selected
       * OPERATIONAL_ROUTE.
       */
      const current =
        sessionId
          ? assignments.data.find(
              (assignment) =>
                assignment.status ===
                  'ACTIVE' &&
                assignment.booking
                  .session?.id ===
                  sessionId,
            )
          : assignments.data.find(
              (assignment) =>
                assignment.status ===
                  'ACTIVE' &&
                assignment.booking
                  .session &&
                ACTIVE_STATUSES.includes(
                  assignment.booking
                    .session.status,
                ),
            );

      sessionId =
        sessionId ??
        current?.booking.session?.id;

      setActiveAssignment(
        current ?? null,
      );

      if (!sessionId) {
        setLiveSession(null);
        return;
      }

      const response =
        await getSession(
          authSession.accessToken,
          sessionId,
        );

      setLiveSession(
        response.data,
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not load this session.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    authSession?.accessToken,
    params.sessionId,
  ]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);

      void load();

      const timer =
        setInterval(() => {
          void load();
        }, 5000);

      return () =>
        clearInterval(timer);
    }, [load]),
  );

  async function markEnRoute() {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    try {
      setBusy(true);
      setError(null);

      await markSessionEnRoute(
        authSession.accessToken,
        liveSession.id,
      );

      await load();
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not update your journey.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function markArrived() {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    try {
      setBusy(true);
      setError(null);

      const permission =
        await Location
          .requestForegroundPermissionsAsync();

      if (
        permission.status !==
        'granted'
      ) {
        throw new Error(
          'Location permission is required to confirm arrival.',
        );
      }

      const current =
        await Location
          .getCurrentPositionAsync({
            accuracy:
              Location.Accuracy.High,
          });

      await markSessionArrived(
        authSession.accessToken,
        liveSession.id,
        {
          latitude:
            current.coords.latitude,

          longitude:
            current.coords.longitude,

          accuracyMeters:
            current.coords.accuracy ??
            undefined,
        },
      );

      await load();
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not confirm your arrival.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function startWithPin() {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    if (!/^\d{4}$/.test(pin)) {
      setError(
        'Enter the 4-digit PIN given to you by the client.',
      );

      return;
    }

    try {
      setBusy(true);
      setError(null);

      await verifySessionPin(
        authSession.accessToken,
        liveSession.id,
        pin,
      );

      setPin('');

      await load();
    } catch (e: any) {
      setError(
        e?.message ||
          'The PIN could not be verified.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function openDirections() {
    if (!liveSession) return;

    const location =
      liveSession.booking
        .serviceLocation;

    const lat =
      Number(location.latitude);

    const lng =
      Number(location.longitude);

    const url =
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

    await Linking.openURL(url);
  }

  async function updateActivity(
    activityId: string,
    action:
      | 'start'
      | 'complete',
  ) {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    try {
      setBusy(true);
      setError(null);

      if (action === 'start') {
        await startSessionActivity(
          authSession.accessToken,
          liveSession.id,
          activityId,
        );
      } else {
        await completeSessionActivity(
          authSession.accessToken,
          liveSession.id,
          activityId,
        );
      }

      await load();
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not update this activity.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (
      !authSession?.accessToken ||
      !liveSession ||
      busy
    ) {
      return;
    }

    try {
      setBusy(true);
      setError(null);

      await requestSessionFinish(
        authSession.accessToken,
        liveSession.id,
      );

      await load();
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not request completion.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator
            color={theme.colors.primary}
          />

          <Text style={styles.loadingText}>
            Loading your assignment…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!liveSession) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.screen}>
          <Text style={styles.title}>
            Active Session
          </Text>

          <View style={styles.center}>
            <View style={styles.circle}>
              <Text style={styles.dot}>
                •
              </Text>
            </View>

            <Text style={styles.emptyTitle}>
              No active assignment
            </Text>

            <Text style={styles.emptyBody}>
              Your confirmed assignment
              will appear here when it is
              ready to begin.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const location =
    activeAssignment?.booking
      .serviceLocation ??
    liveSession.booking
      .serviceLocation;

  const operationalJourney =
    activeAssignment?.booking
      .transportJourneys?.[0] ??
    null;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={
          styles.scroll
        }
      >
        <Text style={styles.title}>
          Active Session
        </Text>

        <Text style={styles.eyebrow}>
          {statusLabel(
            liveSession.status,
          )}
        </Text>

        <Text style={styles.code}>
          {liveSession.publicCode}
        </Text>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>
              {error}
            </Text>
          </View>
        ) : null}

        <View style={styles.mapCard}>
          <View style={styles.mapPreview}>
            <View style={styles.destinationPin}>
              <Text
                style={
                  styles.destinationPinText
                }
              >
                ●
              </Text>
            </View>

            <Text style={styles.mapTitle}>
              Service location
            </Text>

            <Text style={styles.mapAddress}>
              {location.label ||
                location.addressText}
            </Text>

            <Text style={styles.mapPrivacy}>
              Exact destination is available
              because this assignment is
              confirmed.
            </Text>
          </View>

          <Pressable
            onPress={() =>
              void openDirections()
            }
            style={styles.directionsButton}
          >
            <Text
              style={
                styles.directionsText
              }
            >
              Directions
            </Text>
          </Pressable>
        </View>

        {operationalJourney ? (
          <View style={styles.routeCard}>
            <View style={styles.routeHeader}>
              <View style={styles.routeHeaderCopy}>
                <Text style={styles.routeEyebrow}>
                  RECOMMENDED JOURNEY
                </Text>

                <Text style={styles.routeTitle}>
                  {formatJourneyModes(
                    operationalJourney.legs,
                  )}
                </Text>
              </View>

              <Text style={styles.routeEta}>
                {formatDuration(
                  operationalJourney
                    .totalDurationSeconds,
                )}
              </Text>
            </View>

            <View style={styles.routeMetrics}>
              <Text style={styles.routeMetric}>
                {formatDistance(
                  operationalJourney
                    .totalDistanceMeters,
                )}
              </Text>

              <Text style={styles.routeMetricDot}>
                •
              </Text>

              <Text style={styles.routeMetric}>
                {operationalJourney.transferCount ===
                0
                  ? 'No transfers'
                  : operationalJourney.transferCount ===
                      1
                    ? '1 transfer'
                    : `${operationalJourney.transferCount} transfers`}
              </Text>
            </View>

            {operationalJourney.legs.map(
              (leg) => (
                <View
                  key={leg.id}
                  style={styles.routeLeg}
                >
                  <View style={styles.routeLegBadge}>
                    <Text
                      style={
                        styles.routeLegBadgeText
                      }
                    >
                      {leg.sequence}
                    </Text>
                  </View>

                  <View style={styles.routeLegCopy}>
                    <Text
                      style={
                        styles.routeLegTitle
                      }
                    >
                      {transportModeLabel(
                        leg.mode,
                      )}
                    </Text>

                    <Text
                      style={
                        styles.routeLegMeta
                      }
                    >
                      {formatDistance(
                        leg.distanceMeters,
                      )}
                      {'  •  '}
                      {formatDuration(
                        leg.durationSeconds,
                      )}
                    </Text>
                  </View>
                </View>
              ),
            )}

            <Text style={styles.routeNote}>
              This route uses the exact confirmed
              destination. It does not change the
              client&apos;s accepted transport charge.
            </Text>
          </View>
        ) : (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>
              Route guidance unavailable
            </Text>

            <Text style={styles.infoBody}>
              You can still use Directions to navigate
              to the exact confirmed service location.
            </Text>
          </View>
        )}

        <View style={styles.detailsCard}>
          <Row
            label="Starts"
            value={formatDateTime(
              liveSession
                .scheduledStartAt,
            )}
          />

          <Row
            label="Ends"
            value={formatDateTime(
              liveSession
                .scheduledEndAt,
            )}
          />

          <Row
            label="Location"
            value={
              location.addressText
            }
          />
        </View>

        {liveSession.status ===
        'UPCOMING' ? (
          <Pressable
            disabled={busy}
            onPress={() =>
              void markEnRoute()
            }
            style={styles.primary}
          >
            {busy ? (
              <ActivityIndicator
                color={
                  theme.colors.midnight
                }
              />
            ) : (
              <Text
                style={
                  styles.primaryText
                }
              >
                On My Way
              </Text>
            )}
          </Pressable>
        ) : null}

        {liveSession.status ===
        'CT_EN_ROUTE' ? (
          <>
            <View style={styles.infoBox}>
              <Text
                style={
                  styles.infoTitle
                }
              >
                You’re on the way
              </Text>

              <Text
                style={
                  styles.infoBody
                }
              >
                Use Directions to navigate
                to the service location.
                Confirm arrival when you
                reach the client.
              </Text>
            </View>

            <Pressable
              disabled={busy}
              onPress={() =>
                void markArrived()
              }
              style={styles.primary}
            >
              {busy ? (
                <ActivityIndicator
                  color={
                    theme.colors
                      .midnight
                  }
                />
              ) : (
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  I Have Arrived
                </Text>
              )}
            </Pressable>
          </>
        ) : null}

        {liveSession.status ===
        'CT_ARRIVED' ? (
          <View style={styles.pinCard}>
            <Text style={styles.pinTitle}>
              Enter the Client PIN
            </Text>

            <Text style={styles.pinBody}>
              Ask the client for the
              4-digit PIN shown on their
              phone.
            </Text>

            <TextInput
              value={pin}
              onChangeText={(value) =>
                setPin(
                  value
                    .replace(/\D/g, '')
                    .slice(0, 4),
                )
              }
              keyboardType="number-pad"
              maxLength={4}
              placeholder="••••"
              placeholderTextColor={
                theme.colors.muted
              }
              style={styles.pinInput}
            />

            <Pressable
              disabled={
                busy ||
                pin.length !== 4
              }
              onPress={() =>
                void startWithPin()
              }
              style={[
                styles.primary,
                pin.length !== 4 &&
                  styles.disabled,
              ]}
            >
              <Text
                style={
                  styles.primaryText
                }
              >
                Start Session
              </Text>
            </Pressable>
          </View>
        ) : null}

        {liveSession.status ===
        'IN_PROGRESS' ? (
          <>
            <View style={styles.timerCard}>
              <Text
                style={
                  styles.timerLabel
                }
              >
                SESSION IN PROGRESS
              </Text>

              <Text style={styles.timer}>
                {elapsedTime(
                  liveSession.startedAt,
                )}
              </Text>

              <Text
                style={
                  styles.timerCaption
                }
              >
                Started{' '}
                {liveSession.startedAt
                  ? formatTime(
                      liveSession.startedAt,
                    )
                  : '—'}
              </Text>
            </View>

            <Text
              style={
                styles.sectionTitle
              }
            >
              Activities
            </Text>

            {liveSession.activities
              .map((activity) => (
                <View
                  key={activity.id}
                  style={
                    styles.activityCard
                  }
                >
                  <View
                    style={
                      styles.activityCopy
                    }
                  >
                    <Text
                      style={
                        styles
                          .activityTitle
                      }
                    >
                      {activity.title}
                    </Text>

                    <Text
                      style={
                        styles
                          .activityStatus
                      }
                    >
                      {activityLabel(
                        activity.status,
                      )}
                    </Text>
                  </View>

                  {activity.status ===
                  'PENDING' ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        void updateActivity(
                          activity.id,
                          'start',
                        )
                      }
                    >
                      <Text
                        style={
                          styles
                            .activityAction
                        }
                      >
                        Start
                      </Text>
                    </Pressable>
                  ) : null}

                  {activity.status ===
                  'IN_PROGRESS' ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        void updateActivity(
                          activity.id,
                          'complete',
                        )
                      }
                    >
                      <Text
                        style={
                          styles
                            .activityAction
                        }
                      >
                        Complete
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}

            <Pressable
              disabled={busy}
              onPress={() =>
                void finish()
              }
              style={styles.finishButton}
            >
              <Text
                style={
                  styles.finishText
                }
              >
                Request Completion
              </Text>
            </Pressable>
          </>
        ) : null}

        {liveSession.status ===
        'COMPLETION_REQUESTED' ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>
              Waiting for the client
            </Text>

            <Text style={styles.infoBody}>
              Your work timer has stopped.
              The client can now confirm
              completion. The session will
              also complete automatically
              if no action is taken.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}


function transportModeLabel(
  mode: string,
) {
  switch (mode) {
    case 'WALK':
      return 'Walk';

    case 'BODA':
      return 'Boda';

    case 'PUBLIC_TAXI':
      return 'Public Taxi';

    case 'OWN_TRANSPORT':
      return 'Own Transport';

    default:
      return mode;
  }
}

function formatJourneyModes(
  legs: Array<{ mode: string }>,
) {
  if (legs.length === 0) {
    return 'Route ready';
  }

  return legs
    .map((leg) =>
      transportModeLabel(
        leg.mode,
      ),
    )
    .join(' → ');
}

function formatDistance(
  meters: number,
) {
  if (meters < 1000) {
    return `${Math.max(
      0,
      Math.round(meters),
    )} m`;
  }

  return `${(
    meters / 1000
  ).toFixed(1)} km`;
}

function formatDuration(
  seconds: number,
) {
  const minutes = Math.max(
    1,
    Math.round(seconds / 60),
  );

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours =
    Math.floor(minutes / 60);

  const remaining =
    minutes % 60;

  return remaining === 0
    ? `${hours} hr`
    : `${hours} hr ${remaining} min`;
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

function statusLabel(
  status: string,
) {
  switch (status) {
    case 'UPCOMING':
      return 'UPCOMING';

    case 'CT_EN_ROUTE':
      return 'ON MY WAY';

    case 'CT_ARRIVED':
      return 'ARRIVED';

    case 'IN_PROGRESS':
      return 'SESSION IN PROGRESS';

    case 'COMPLETION_REQUESTED':
      return 'FINISHING';

    default:
      return status;
  }
}

function activityLabel(
  status: string,
) {
  switch (status) {
    case 'PENDING':
      return 'Not started';

    case 'IN_PROGRESS':
      return 'In progress';

    case 'COMPLETED':
      return 'Completed';

    case 'CANNOT_PERFORM':
      return 'Cannot perform';

    case 'REQUIRES_REVIEW':
      return 'Needs review';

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

function formatTime(
  value: string,
) {
  return new Date(value)
    .toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
}

function elapsedTime(
  startedAt?: string | null,
) {
  if (!startedAt) {
    return '00:00:00';
  }

  const seconds = Math.max(
    0,
    Math.floor(
      (
        Date.now() -
        new Date(
          startedAt,
        ).getTime()
      ) / 1000,
    ),
  );

  const hours = Math.floor(
    seconds / 3600,
  );

  const minutes = Math.floor(
    (seconds % 3600) / 60,
  );

  const remaining =
    seconds % 60;

  return [
    hours,
    minutes,
    remaining,
  ]
    .map((value) =>
      String(value).padStart(
        2,
        '0',
      ),
    )
    .join(':');
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor:
      theme.colors.midnight,
  },

  screen: {
    flex: 1,
    padding: 20,
  },

  scroll: {
    padding: 20,
    paddingBottom: 50,
  },

  title: {
    color: theme.colors.white,
    fontSize: 28,
    fontWeight: '800',
  },

  eyebrow: {
    marginTop: 8,
    color:
      theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  code: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 11,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },

  loadingText: {
    marginTop: 10,
    color: theme.colors.muted,
  },

  circle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(35,169,189,0.12)',
    borderWidth: 1,
    borderColor:
      theme.colors.primaryDark,
  },

  dot: {
    color:
      theme.colors.primaryLight,
    fontSize: 40,
  },

  emptyTitle: {
    marginTop: 16,
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },

  emptyBody: {
    marginTop: 8,
    maxWidth: 320,
    color: theme.colors.muted,
    textAlign: 'center',
    lineHeight: 21,
  },

  errorBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor:
      'rgba(231,76,60,.08)',
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,.4)',
  },

  error: {
    color: '#FF9C91',
    fontSize: 12,
    lineHeight: 18,
  },

  mapCard: {
    marginTop: 20,
    overflow: 'hidden',
    borderRadius: 22,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.primaryDark,
  },

  mapPreview: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    backgroundColor:
      'rgba(35,169,189,.06)',
  },

  destinationPin: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(231,76,60,.12)',
  },

  destinationPinText: {
    color: theme.colors.error,
    fontSize: 24,
  },

  mapTitle: {
    marginTop: 12,
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },

  mapAddress: {
    marginTop: 5,
    maxWidth: 300,
    color:
      theme.colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },

  mapPrivacy: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 10,
    textAlign: 'center',
  },

  directionsButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primary,
  },

  directionsText: {
    color:
      theme.colors.midnight,
    fontWeight: '900',
  },


  routeCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor:
      theme.colors.card,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  routeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  routeHeaderCopy: {
    flex: 1,
  },

  routeEyebrow: {
    color:
      theme.colors.primaryLight,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
  },

  routeTitle: {
    marginTop: 5,
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },

  routeEta: {
    marginLeft: 14,
    color:
      theme.colors.primaryLight,
    fontSize: 15,
    fontWeight: '900',
  },

  routeMetrics: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },

  routeMetric: {
    color: theme.colors.muted,
    fontSize: 11,
  },

  routeMetricDot: {
    marginHorizontal: 8,
    color: theme.colors.muted,
    fontSize: 10,
  },

  routeLeg: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },

  routeLegBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(35,169,189,.12)',
  },

  routeLegBadgeText: {
    color:
      theme.colors.primaryLight,
    fontSize: 11,
    fontWeight: '900',
  },

  routeLegCopy: {
    marginLeft: 10,
    flex: 1,
  },

  routeLegTitle: {
    color:
      theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },

  routeLegMeta: {
    marginTop: 2,
    color: theme.colors.muted,
    fontSize: 10,
  },

  routeNote: {
    marginTop: 14,
    color: theme.colors.muted,
    fontSize: 10,
    lineHeight: 15,
  },

  detailsCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor:
      theme.colors.card,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  row: {
    flexDirection: 'row',
    marginBottom: 10,
  },

  rowLabel: {
    width: 70,
    color: theme.colors.muted,
    fontSize: 11,
  },

  rowValue: {
    flex: 1,
    color:
      theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },

  primary: {
    marginTop: 16,
    minHeight: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primary,
  },

  primaryText: {
    color:
      theme.colors.midnight,
    fontSize: 14,
    fontWeight: '900',
  },

  infoBox: {
    marginTop: 16,
    padding: 16,
    borderRadius: 17,
    backgroundColor:
      'rgba(35,169,189,.08)',
    borderWidth: 1,
    borderColor:
      'rgba(35,169,189,.25)',
  },

  infoTitle: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '800',
  },

  infoBody: {
    marginTop: 6,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },

  pinCard: {
    marginTop: 16,
    padding: 18,
    borderRadius: 20,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.primaryDark,
  },

  pinTitle: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },

  pinBody: {
    marginTop: 7,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },

  pinInput: {
    marginTop: 18,
    minHeight: 62,
    borderRadius: 15,
    paddingHorizontal: 18,
    color: theme.colors.white,
    backgroundColor:
      theme.colors.card,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 14,
  },

  disabled: {
    opacity: 0.45,
  },

  timerCard: {
    marginTop: 18,
    padding: 22,
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor:
      'rgba(46,204,113,.07)',
    borderWidth: 1,
    borderColor:
      'rgba(46,204,113,.30)',
  },

  timerLabel: {
    color: theme.colors.success,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  timer: {
    marginTop: 8,
    color: theme.colors.success,
    fontSize: 33,
    fontWeight: '900',
  },

  timerCaption: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 11,
  },

  sectionTitle: {
    marginTop: 24,
    marginBottom: 10,
    color: theme.colors.white,
    fontSize: 17,
    fontWeight: '800',
  },

  activityCard: {
    marginBottom: 9,
    minHeight: 66,
    padding: 14,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor:
      theme.colors.card,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  activityCopy: {
    flex: 1,
  },

  activityTitle: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '700',
  },

  activityStatus: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 10,
  },

  activityAction: {
    marginLeft: 12,
    color:
      theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '800',
  },

  finishButton: {
    marginTop: 20,
    minHeight: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor:
      theme.colors.error,
  },

  finishText: {
    color: theme.colors.error,
    fontSize: 14,
    fontWeight: '900',
  },
});