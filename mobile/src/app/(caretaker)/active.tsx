// CARETAKE_ACTIVE_FLOATING_PANEL_V1
// CARETAKE_CARETAKER_STALE_SESSION_AFTER_WITHDRAW_V1
import { typography as careTypography } from '@/design/typography';
import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  router,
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
  withdrawCaretakerAssignment,
  type CaretakerAssignment,
} from '@/lib/caretaker-api';

import {
  completeSessionActivity,
  getSession,
  markSessionArrived,
  markSessionEnRoute,
  requestSessionFinish,
  flagSessionActivity,
  startSessionActivity,
  verifySessionPin,
  type MobileSession,
} from '@/lib/session-api';

import { mobileTheme as theme } from '@/design';
import { InlineFieldError } from '@/components/form/InlineFieldError';
import { CareTakeMapPreview } from '@/components/care/CareTakeMapPreview';
import { getUserErrorMessage } from '@/lib/user-error';
import { reportSessionIncident } from '@/lib/safety-api';
import { confirmSessionPhysicalPaymentReceived } from '@/lib/finance-api';

const ACTIVE_STATUSES = [
  'UPCOMING',
  'CT_EN_ROUTE',
  'CT_ARRIVED',
  'IN_PROGRESS',
  'COMPLETION_REQUESTED',
  'COMPLETION_CONFIRMED',
];

export default function CareTakerActiveScreen() {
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

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');

  const withdrawReasonError =
    withdrawReason
      .trim()
      .length >=
    3
      ? ''
      : 'Enter at least 3 characters explaining why you need to withdraw.';


  const [skipActivityId, setSkipActivityId] =
    useState<string | null>(null);
  const [skipReason, setSkipReason] =
    useState('');

  const skipReasonError =
    skipReason
      .trim()
      .length >=
    3
      ? ''
      : 'Enter a short reason before saving.';
  const [reportNotes, setReportNotes] =
    useState('');
  const [incidentDescription, setIncidentDescription] =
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
       * source for the exact destination after
       * the assignment has been accepted.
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

      if (
        sessionId &&
        !current
      ) {
        setActiveAssignment(
          null,
        );

        setLiveSession(
          null,
        );

        router.replace(
          '/(caretaker)',
        );

        return;
      }

      sessionId =
        sessionId ??
        current?.booking.session?.id;

      setActiveAssignment(
        current ?? null,
      );

      if (!sessionId) {
        setLiveSession(null);

        router.replace(
          '/(caretaker)',
        );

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
        getUserErrorMessage(e, 'We could not load this session. Please try again.'),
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
        getUserErrorMessage(e, 'We could not mark you as on the way. Please try again.'),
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
        setError(
          'Allow location access to confirm that you have arrived at the care location.',
        );
        return;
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
        getUserErrorMessage(e, 'We could not confirm your arrival. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function withdrawFromBooking() {
    if (!authSession?.accessToken || !activeAssignment || busy) return;
    const reason = withdrawReason.trim();
    if (reason.length < 3) {
      setError('Please enter a reason of at least 3 characters before withdrawing from this booking.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await withdrawCaretakerAssignment(
        authSession.accessToken,
        activeAssignment.id,
        reason,
      );
      setWithdrawOpen(false);
      setWithdrawReason('');
      setLiveSession(null);
      setActiveAssignment(null);

      router.replace(
        '/(caretaker)',
      );
    } catch (e: unknown) {
      setError(getUserErrorMessage(
        e,
        'We could not withdraw you from this booking. Please try again.',
      ));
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
        'Enter the 4-digit verification code shown by the client.',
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
        getUserErrorMessage(e, 'We could not verify the code. Check the 4-digit verification code with the client and try again.'),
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
        getUserErrorMessage(e, 'We could not update this activity. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function skipActivity() {
    if (!authSession?.accessToken || !liveSession || !skipActivityId || busy) return;
    if (skipReason.trim().length < 3) {
      setError('Give a short reason for the skipped activity.');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      await flagSessionActivity(
        liveSession.id,
        skipActivityId,
        { reason: skipReason.trim() },
      );
      setSkipActivityId(null);
      setSkipReason('');
      await load();
    } catch (e: any) {
      setError(getUserErrorMessage(e, 'We could not record the skipped activity.'));
    } finally {
      setBusy(false);
    }
  }

  async function reportIncident() {
    if (!liveSession || !incidentDescription.trim() || busy) return;
    if (incidentDescription.trim().length < 10) {
      setError('Describe the incident in at least 10 characters.');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      await reportSessionIncident({
        sessionId: liveSession.id,
        bookingId: liveSession.bookingId,
        type: 'OTHER',
        description: incidentDescription.trim(),
        immediateActionTaken: undefined,
      });
      setIncidentDescription('');
      setError('Incident reported to CareTake.');
    } catch (e: any) {
      setError(getUserErrorMessage(e, 'We could not report the incident. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmPaymentReceived() {
    if (!authSession?.accessToken || !liveSession || busy) return;

    const amount =
      liveSession.billing?.expectedAmount;

    if (!amount || amount <= 0) {
      setError(
        'The payment amount is not available yet. Refresh the session or contact CareTake support.',
      );
      return;
    }

    try {
      setBusy(true);
      setError(null);

      await confirmSessionPhysicalPaymentReceived(
        liveSession.id,
        amount,
      );

      await load();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not confirm the client payment. Check that you received the full amount and try again.',
        ),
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

    const unresolved = liveSession.activities.filter(
      activity => !['COMPLETED', 'CANNOT_PERFORM', 'REMOVED'].includes(activity.status),
    );
    if (unresolved.length > 0) {
      setError('Complete or skip every remaining activity before requesting completion.');
      return;
    }

    try {
      setBusy(true);
      setError(null);

      await requestSessionFinish(
        authSession.accessToken,
        liveSession.id,
        { notes: reportNotes.trim() || undefined },
      );

      await load();
    } catch (e: any) {
      setError(
        getUserErrorMessage(e, 'We could not submit your completion report. Please try again.'),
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
      <SafeAreaView
        style={
          styles.overlaySafe
        }
      >
        <View
          style={
            styles.redirecting
          }
        >
          <ActivityIndicator
            color={
              theme.colors.primary
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  const location =
    activeAssignment?.booking
      .serviceLocation ??
    liveSession.booking
      .serviceLocation;
  return (
    <SafeAreaView
      style={
        styles.overlaySafe
      }
    >
      <View
        style={
          styles.overlayBackdrop
        }
      >
        <View
          style={
            styles.floatingPanel
          }
        >
      <ScrollView
        contentContainerStyle={
          styles.scroll
        }
      >
        <View style={styles.activeHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to Care"
            onPress={() =>
              router.replace(
                '/(caretaker)',
              )
            }
            style={styles.backButton}
          >
            <Text style={styles.backButtonText}>Close</Text>
          </Pressable>
          <View style={styles.activeHeaderCopy}>
            <Text style={styles.title}>Active Care</Text>
            <Text style={styles.eyebrow}>
              {statusLabel(liveSession.status)}
            </Text>
            <Text style={styles.code}>{liveSession.publicCode}</Text>
          </View>
        </View>

        <View style={styles.careDetailsCard}>
          <Text style={styles.careDetailsEyebrow}>CARE DETAILS</Text>
          <Text style={styles.careDetailsTitle}>
            {careServiceLabel(liveSession.booking.serviceType)}
          </Text>
          <Text style={styles.careDetailsLine}>
            Requested: {careDurationLabel(liveSession)} · estimate basis
          </Text>
          {liveSession.actualWorkedSeconds != null ? (
            <>
              <Text style={styles.careDetailsLine}>
                Actual care: {durationFromSeconds(liveSession.actualWorkedSeconds)} · final charge basis
              </Text>
              {liveSession.billing?.expectedAmount != null ? (
                <Text style={styles.careDetailsLine}>
                  Final client amount: {formatMoney(
                    liveSession.billing.expectedAmount,
                    liveSession.billing.currency,
                  )}
                </Text>
              ) : null}
            </>
          ) : liveSession.startedAt ? (
            <Text style={styles.careDetailsLine}>Actual care: in progress</Text>
          ) : null}
          <Text style={styles.careDetailsLine}>{formatDateTime(liveSession.scheduledStartAt)}</Text>
          <Text style={styles.careDetailsLine}>{location.label || location.addressText}</Text>
          {liveSession.booking.publicCode ? (
            <Text style={styles.careDetailsCode}>{liveSession.booking.publicCode}</Text>
          ) : null}
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>
              {error}
            </Text>
          </View>
        ) : null}

        {['UPCOMING', 'CT_EN_ROUTE'].includes(liveSession.status) ? (
          <>
          <View style={styles.mapCard}>
            <CareTakeMapPreview
              coordinate={{
                latitude: Number(location.latitude),
                longitude: Number(location.longitude),
              }}
              label={location.label || 'Service location'}
              address={location.addressText}
              height={260}
            />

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
  
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>Navigate to the client</Text>
            <Text style={styles.infoBody}>
              Use Directions to open the exact confirmed care location in Google Maps.
            </Text>
          </View>
  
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
  
  
          </>
        ) : null}

        {['CT_ARRIVED', 'IN_PROGRESS', 'COMPLETION_REQUESTED', 'COMPLETION_CONFIRMED'].includes(liveSession.status) ? (
          <View style={styles.detailsCard}>
            <Row
              label="Location"
              value={location.addressText}
            />
          </View>
        ) : null}

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>
            {liveSession.status === 'UPCOMING'
              ? 'Ready to travel'
              : liveSession.status === 'CT_EN_ROUTE'
                ? 'Travel to the client'
                : liveSession.status === 'CT_ARRIVED'
                  ? 'Verify with the client'
                  : liveSession.status === 'IN_PROGRESS'
                    ? 'Care is in progress'
                    : liveSession.status === 'COMPLETION_REQUESTED'
                      ? 'Care report submitted'
                      : 'Care completed'}
          </Text>
          <Text style={styles.infoBody}>
            {liveSession.status === 'UPCOMING'
              ? 'Paid care time has not started. Tap On My Way when you begin travelling.'
              : liveSession.status === 'CT_EN_ROUTE'
                ? 'Travel time does not consume the client’s paid care time. Confirm arrival at the care location.'
                : liveSession.status === 'CT_ARRIVED'
                  ? 'Paid care starts only after the client’s 4-digit verification code is confirmed.'
                  : liveSession.status === 'IN_PROGRESS'
                    ? 'Paid care is active. Work through the agreed activities and record anything that cannot be completed.'
                    : liveSession.status === 'COMPLETION_REQUESTED'
                      ? 'The actual end time has been recorded. Waiting for client confirmation or automatic confirmation.'
                      : 'Completion is confirmed.'}
          </Text>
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
                  theme.colors.background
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
                    theme.colors.background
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

        {['UPCOMING', 'CT_EN_ROUTE', 'CT_ARRIVED'].includes(liveSession.status) ? (
          <Pressable
            disabled={busy}
            onPress={() => {
              setWithdrawReason('');
              setError(null);
              setWithdrawOpen(true);
            }}
            style={styles.withdrawButton}
          >
            <Text style={styles.withdrawButtonText}>Withdraw from Booking</Text>
          </Pressable>
        ) : null}

        {liveSession.status ===
        'CT_ARRIVED' ? (
          <View style={styles.pinCard}>
            <Text style={styles.pinTitle}>
              Enter the Client Verification Code
            </Text>

            <Text style={styles.pinBody}>
              Ask the client for the
              4-digit verification code shown on their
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
                theme.colors.textSecondary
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
                {elapsedCareTime(liveSession.startedAt)}
              </Text>

              <Text style={styles.timerCaption}>
                {new Date(liveSession.scheduledEndAt).getTime() <= Date.now()
                  ? 'Booked time ended. Care continues until completion is confirmed.'
                  : `${bookedTimeRemaining(liveSession.scheduledEndAt)} remaining · booked until ${formatTime(liveSession.scheduledEndAt)}`}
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
                  'REQUIRES_REVIEW' ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        void updateActivity(
                          activity.id,
                          'start',
                        )
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Accept and start ${activity.title}`}
                    >
                      <Text style={styles.activityAction}>
                        Accept & Start
                      </Text>
                    </Pressable>
                  ) : null}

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

                  {!['COMPLETED', 'CANNOT_PERFORM', 'REMOVED'].includes(activity.status) ? (
                    <Pressable
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel="Unable to complete this activity"
                      onPress={() => {
                        setSkipActivityId(activity.id);
                        setSkipReason('');
                      }}
                    >
                      <Text style={styles.skipAction}>Unable to Complete</Text>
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

            {skipActivityId ? (
              <View style={styles.reportBox}>
                <Text style={styles.infoTitle}>Why can this activity not be completed?</Text>
                <TextInput
                  value={skipReason}
                  onChangeText={setSkipReason}
                  placeholder="Explain why this activity cannot be completed"
                  placeholderTextColor={theme.colors.textSecondary}
                  multiline
                  style={styles.reportInput}
                />

                <InlineFieldError
                  message={
                    skipReason
                      ? skipReasonError
                      : ''
                  }
                />

                <Pressable
                  disabled={
                    busy ||
                    !!skipReasonError
                  }
                  onPress={() =>
                    void skipActivity()
                  }
                  style={
                    styles.secondaryAction
                  }
                >
                  <Text style={styles.secondaryActionText}>Save Reason</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.reportBox}>
              <Text style={styles.infoTitle}>Caretaker report</Text>
              <Text style={styles.infoBody}>
                Complete or mark every activity you could not perform before submitting your care report. The actual end time is recorded when you submit it.
              </Text>
              <TextInput
                value={reportNotes}
                onChangeText={setReportNotes}
                placeholder="Optional completion notes"
                placeholderTextColor={theme.colors.textSecondary}
                multiline
                style={styles.reportInput}
              />
              <TextInput
                value={incidentDescription}
                onChangeText={setIncidentDescription}
                placeholder="Incident description (only if something happened)"
                placeholderTextColor={theme.colors.textSecondary}
                multiline
                style={styles.reportInput}
              />
              {incidentDescription.trim() ? (
                <Pressable disabled={busy} onPress={() => void reportIncident()} style={styles.incidentButton}>
                  <Text style={styles.incidentText}>Report Incident</Text>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Request completion"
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
                Submit Care Report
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
              Your care report has been submitted and the actual end time is recorded.
              The client can confirm completion now. If no problem is reported,
              completion is confirmed automatically after the 10-minute grace period.
            </Text>
          </View>
        ) : null}

        {liveSession.status === 'COMPLETION_CONFIRMED' ? (
          <View style={styles.paymentCard}>
            <Text style={styles.infoTitle}>Confirm client payment</Text>
            <Text style={styles.paymentAmount}>
              {liveSession.billing?.expectedAmount != null
                ? formatMoney(
                    liveSession.billing.expectedAmount,
                    liveSession.billing.currency,
                  )
                : 'Final amount unavailable'}
            </Text>
            <Text style={styles.infoBody}>
              Care is complete. Receive the full amount directly from the client before confirming below.
              CareTake will then record your earning and calculate the CareTake fee separately.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm full client payment received"
              disabled={busy}
              onPress={() => void confirmPaymentReceived()}
              style={[styles.primary, busy && styles.disabled]}
            >
              {busy ? (
                <ActivityIndicator color={theme.colors.background} />
              ) : (
                <Text style={styles.primaryText}>I Received the Full Payment</Text>
              )}
            </Pressable>
            <Text style={styles.paymentNote}>
              Do not confirm until the money has actually been received.
            </Text>
          </View>
        ) : null}

        <Modal
          visible={withdrawOpen}
          transparent
          animationType="fade"
          onRequestClose={() => !busy && setWithdrawOpen(false)}
        >
          <View style={styles.withdrawBackdrop}>
            <View style={styles.withdrawCard}>
              <Text style={styles.withdrawTitle}>Withdraw from Booking</Text>
              <Text style={styles.withdrawBody}>
                You may withdraw before the client's verification code is confirmed. CareTake will immediately search for another eligible caretaker.
              </Text>
              <TextInput
                value={withdrawReason}
                onChangeText={setWithdrawReason}
                editable={!busy}
                multiline
                maxLength={500}
                placeholder="Reason for withdrawing"
                placeholderTextColor={theme.colors.textSecondary}
                style={styles.withdrawInput}
              />

              <InlineFieldError
                message={
                  withdrawReason
                    ? withdrawReasonError
                    : ''
                }
              />

              <Pressable
                disabled={
                  busy ||
                  !!withdrawReasonError
                }
                onPress={() =>
                  void withdrawFromBooking()
                }
                style={
                  styles.withdrawDanger
                }
              >
                <Text style={styles.withdrawDangerText}>{busy ? 'Withdrawing…' : 'Confirm Withdrawal'}</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => setWithdrawOpen(false)} style={styles.secondary}>
                <Text style={styles.secondaryText}>Keep Booking</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </ScrollView>
        </View>
      </View>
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

    case 'COMPLETION_CONFIRMED':
      return 'AWAITING PAYMENT';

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
      return 'Waiting for caretaker approval';

    default:
      return status;
  }
}

function durationFromSeconds(seconds: number) {
  const total = Math.max(0, Math.ceil(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h}h ${m}m` : `${m} min`;
}

function careServiceLabel(value?: string | null) {
  if (!value) return 'Care';
  return value.toLowerCase().split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function careDurationLabel(session: MobileSession) {
  const explicit = Number(session.booking.pricingSnapshot?.durationMinutes);
  const minutes = Number.isFinite(explicit) && explicit > 0
    ? explicit
    : Math.max(0, Math.round(
        (new Date(session.scheduledEndAt).getTime() - new Date(session.scheduledStartAt).getTime()) / 60000,
      ));
  if (!minutes) return 'Duration pending';
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m} min`;
}

function formatMoney(amount: number, currency = 'UGX') {
  return `${currency} ${Math.round(amount).toLocaleString()}`;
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

function elapsedCareTime(startedAt?: string | null) {
  if (!startedAt) {
    return '00:00:00';
  }

  const startMs = new Date(startedAt).getTime();
  if (!Number.isFinite(startMs)) {
    return '00:00:00';
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor((Date.now() - startMs) / 1000),
  );

  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;

  return [hours, minutes, seconds]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
}

function bookedTimeRemaining(scheduledEndAt: string) {
  const remainingSeconds = Math.max(
    0,
    Math.ceil(
      (new Date(scheduledEndAt).getTime() - Date.now()) / 1000,
    ),
  );

  if (remainingSeconds === 0) {
    return 'Booked time ended';
  }

  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;

  return [hours, minutes, seconds]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
}

const styles = StyleSheet.create({
  overlaySafe: {
    flex: 1,
    backgroundColor:
      'rgba(29, 24, 48, 0.12)',
  },

  overlayBackdrop: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 18,
    justifyContent: 'flex-end',
  },

  floatingPanel: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '94%',
    alignSelf: 'center',
    overflow: 'hidden',
    borderRadius: 28,
    backgroundColor:
      theme.colors.background,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    ...Platform.select({
      web: {
        boxShadow:
          '0 20px 60px rgba(45, 36, 84, 0.24)',
      },
      default: {
        shadowColor:
          theme.colors.shadow,
        shadowOpacity: 0.24,
        shadowRadius: 28,
        shadowOffset: {
          width: 0,
          height: 14,
        },
        elevation: 16,
      },
    }),
  },

  redirecting: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  secondary: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryText: {...careTypography.button, color: theme.colors.text},
  safe: {
    flex: 1,
    backgroundColor:
      theme.colors.background,
  },

  screen: {
    flex: 1,
    padding: 20,
  },

  activeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  activeHeaderCopy: {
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

  scroll: {
    padding: 20,
    paddingBottom: 80,
  },

  title: {
    ...careTypography.headline,
    color: theme.colors.text,
  },

  eyebrow: {
    ...careTypography.label,
    marginTop: 8,
    color:
      theme.colors.primaryLight,
  },

  code: {
    ...careTypography.label,
    marginTop: 4,
    color: theme.colors.textSecondary,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },

  loadingText: {
    marginTop: 10,
    color: theme.colors.textSecondary,
  },

  circle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primarySoft,
    borderWidth: 1,
    borderColor:
      theme.colors.primaryDark,
  },

  dot: {
    ...careTypography.body,
    color:
      theme.colors.primaryLight,
  },

  emptyTitle: {
    ...careTypography.headline,
    marginTop: 16,
    color: theme.colors.text,
  },

  emptyBody: {
    ...careTypography.body,
    marginTop: 8,
    maxWidth: 320,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },

  careDetailsCard: {
    marginTop: 16,
    padding: 16,
    borderRadius: 18,
    backgroundColor: theme.colors.primarySoft,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  careDetailsEyebrow: {...careTypography.label, color: theme.colors.primary},
  careDetailsTitle: {...careTypography.headline, marginTop: 5, color: theme.colors.text},
  careDetailsLine: {...careTypography.body, marginTop: 4, color: theme.colors.textSecondary},
  careDetailsCode: {...careTypography.caption, marginTop: 7, color: theme.colors.textSecondary},

  errorBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor:
      theme.colors.dangerSoft,
    borderWidth: 1,
    borderColor:
      theme.colors.danger,
  },

  error: {
    ...careTypography.body,
    color: theme.colors.danger,
  },

  mapCard: {
    marginTop: 20,
    overflow: 'hidden',
    borderRadius: 22,
    backgroundColor:
      theme.colors.surface,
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
      theme.colors.primarySoft,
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
    ...careTypography.body,
    color: theme.colors.danger,
  },

  mapTitle: {
    ...careTypography.headline,
    marginTop: 12,
    color: theme.colors.text,
  },

  mapAddress: {
    ...careTypography.body,
    marginTop: 5,
    maxWidth: 300,
    color:
      theme.colors.textSecondary,
    textAlign: 'center',
  },

  mapPrivacy: {
    ...careTypography.body,
    marginTop: 8,
    color: theme.colors.textSecondary,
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
    ...careTypography.body,
    color:
      theme.colors.background,
  },


  routeCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor:
      theme.colors.surface,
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
    ...careTypography.label,
    color:
      theme.colors.primaryLight,
  },

  routeTitle: {
    ...careTypography.headline,
    marginTop: 5,
    color: theme.colors.text,
  },

  routeEta: {
    ...careTypography.body,
    marginLeft: 14,
    color:
      theme.colors.primaryLight,
  },

  routeMetrics: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },

  routeMetric: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
  },

  routeMetricDot: {
    ...careTypography.body,
    marginHorizontal: 8,
    color: theme.colors.textSecondary,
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
      theme.colors.primarySoft,
  },

  routeLegBadgeText: {
    ...careTypography.label,
    color:
      theme.colors.primaryLight,
  },

  routeLegCopy: {
    marginLeft: 10,
    flex: 1,
  },

  routeLegTitle: {
    ...careTypography.headline,
    color:
      theme.colors.textSecondary,
  },

  routeLegMeta: {
    ...careTypography.caption,
    marginTop: 2,
    color: theme.colors.textSecondary,
  },

  routeNote: {
    ...careTypography.body,
    marginTop: 14,
    color: theme.colors.textSecondary,
  },

  detailsCard: {
    marginTop: 14,
    padding: 18,
    borderRadius: 18,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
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
    ...careTypography.button,
    color:
      theme.colors.background,
  },

  infoBox: {
    marginTop: 16,
    padding: 16,
    borderRadius: 17,
    backgroundColor:
      theme.colors.primarySoft,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  infoTitle: {
    ...careTypography.headline,
    color: theme.colors.text,
  },

  infoBody: {
    ...careTypography.body,
    marginTop: 6,
    color: theme.colors.textSecondary,
  },

  paymentCard: {
    marginTop: 16,
    padding: 18,
    borderRadius: 20,
    backgroundColor: theme.colors.successSoft,
    borderWidth: 1,
    borderColor: theme.colors.success,
  },

  paymentAmount: {
    ...careTypography.headline,
    marginTop: 10,
    color: theme.colors.text,
  },

  paymentNote: {
    ...careTypography.caption,
    marginTop: 10,
    color: theme.colors.textSecondary,
  },

  pinCard: {
    marginTop: 16,
    padding: 18,
    borderRadius: 20,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.primaryDark,
  },

  pinTitle: {
    ...careTypography.headline,
    color: theme.colors.text,
  },

  pinBody: {
    ...careTypography.body,
    marginTop: 7,
    color: theme.colors.textSecondary,
  },

  pinInput: {
    ...careTypography.body,
    marginTop: 18,
    minHeight: 62,
    borderRadius: 15,
    paddingHorizontal: 18,
    color: theme.colors.text,
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    textAlign: 'center',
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
      theme.colors.successSoft,
    borderWidth: 1,
    borderColor:
      theme.colors.success,
  },

  timerLabel: {
    ...careTypography.label,
    color: theme.colors.success,
  },

  timer: {
    ...careTypography.caption,
    marginTop: 8,
    color: theme.colors.success,
  },

  timerCaption: {
    ...careTypography.caption,
    marginTop: 4,
    color: theme.colors.textSecondary,
  },

  sectionTitle: {
    ...careTypography.headline,
    marginTop: 24,
    marginBottom: 10,
    color: theme.colors.text,
  },

  activityCard: {
    marginBottom: 9,
    minHeight: 66,
    padding: 14,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor:
      theme.colors.surface,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  activityCopy: {
    flex: 1,
  },

  activityTitle: {
    ...careTypography.headline,
    color: theme.colors.text,
  },

  activityStatus: {
    ...careTypography.label,
    marginTop: 4,
    color: theme.colors.textSecondary,
  },

  activityAction: {
    ...careTypography.button,
    marginLeft: 12,
    color:
      theme.colors.primaryLight,
  },

  finishButton: {
    marginTop: 20,
    minHeight: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },

  finishText: {
    ...careTypography.body,
    color: '#FFFFFF',
  },

  skipAction: {
    ...careTypography.button,
    color: theme.colors.warning,
    marginRight: 12,
  },
  reportBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  reportInput: {
    minHeight: 72,
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    color: theme.colors.text,
    textAlignVertical: 'top',
  },
  secondaryAction: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  secondaryActionText: {
    ...careTypography.button,
    color: theme.colors.primary,
  },
  incidentButton: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDECEF',
  },
  incidentText: {
    ...careTypography.body,
    color: '#D95568',
  },

  withdrawButton: {
    minHeight: 48, borderRadius: 14, borderWidth: 1,
    borderColor: theme.colors.danger, alignItems: 'center', justifyContent: 'center',
  },
  withdrawButtonText: {...careTypography.button, color: theme.colors.danger},
  withdrawBackdrop: {
    flex: 1, backgroundColor: 'rgba(21,21,33,0.35)', justifyContent: 'center', padding: 20,
  },
  withdrawCard: {
    backgroundColor: theme.colors.surface, borderRadius: 22, borderWidth: 1,
    borderColor: theme.colors.border, padding: 18, gap: 14,
  },
  withdrawTitle: {...careTypography.headline, color: theme.colors.text},
  withdrawBody: {...careTypography.body, color: theme.colors.textSecondary},
  withdrawInput: {
    minHeight: 110, borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: 14, padding: 14, color: theme.colors.text,
    backgroundColor: theme.colors.background, textAlignVertical: 'top',
  },
  withdrawDanger: {
    minHeight: 50, borderRadius: 14, backgroundColor: theme.colors.danger,
    alignItems: 'center', justifyContent: 'center',
  },
  withdrawDangerText: {...careTypography.body, color: '#fff'},
});