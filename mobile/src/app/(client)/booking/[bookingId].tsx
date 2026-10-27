// CARETAKE_WITHDRAW_REMATCH_CLIENT_CANCEL_V1
// CARETAKE_MATCHING_STATUS_AUTH_NULL_FIX_V1
// CARETAKE_CANCEL_WHILE_MATCHING_V1
// CARETAKE_MATCHING_TIMEOUT_STALE_CLEANUP_V1_1
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { typography as careTypography } from '@/design/typography';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useFocusEffect, router } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { submitSessionFeedback, listMyFeedback } from '@/lib/safety-api';
import { useAuth } from '@/context/auth-context';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { cancelBooking, confirmBooking, getBooking, getCaretakerCallAction, getMatchingStatus, retryBookingMatching } from '@/lib/booking-api';
import {
  confirmSessionCompletion,
  getSession,
  issueSessionStartPin,
  type MobileSession,
} from '@/lib/session-api';
import { getUserErrorMessage } from '@/lib/user-error';
import { bookingStatusLabel } from '@/features/client/booking/lifecycle';
import { ActiveCareWorkspace } from '@/features/active-care/ActiveCareWorkspace';

const TERMINAL_BOOKING_STATUSES = new Set([
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
]);

export default function BookingDetailScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { bookingId } = useLocalSearchParams<{
 bookingId: string 
      from?: string | string[];
    }>();
  const id = Array.isArray(bookingId) ? bookingId[0] : bookingId;
  const { session: authSession } = useAuth();

  const [booking, setBooking] = useState<any>(null);
  const [liveSession, setLiveSession] = useState<MobileSession | null>(null);
  const [startPin, setStartPin] = useState<string | null>(null);
  const [confirmingQuote, setConfirmingQuote] = useState(false);
  const [matchingStalled, setMatchingStalled] = useState(false);
  const [retryingMatching, setRetryingMatching] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [matchingRemainingSeconds, setMatchingRemainingSeconds] = useState<number | null>(null);
  const [pinExpiresAt, setPinExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  useEffect(() => {
    if (!liveSession?.id || liveSession.status !== 'COMPLETED') return;
    let cancelled = false;
    void listMyFeedback()
      .then(response => {
        if (!cancelled) {
          setFeedbackSubmitted(
            response.data.some(item => item.sessionId === liveSession.id),
          );
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [liveSession?.id, liveSession?.status]);

  async function submitFeedback() {
    if (!liveSession?.id || feedbackRating < 1 || feedbackRating > 5) return;
    setFeedbackBusy(true);
    setFeedbackError(null);
    try {
      await submitSessionFeedback(liveSession.id, {
        rating: feedbackRating,
        ...(feedbackComment.trim()
          ? { comment: feedbackComment.trim() }
          : {}),
      });
      setFeedbackSubmitted(true);
    } catch (e) {
      setFeedbackError(
        getUserErrorMessage(
          e,
          'We could not submit your feedback. Please try again.',
        ),
      );
    } finally {
      setFeedbackBusy(false);
    }
  }

  const load = useCallback(async () => {
    if (!id || !authSession?.accessToken) return;

    try {
      setError('');

      const bookingResponse = await getBooking(authSession.accessToken, id);
      const nextBooking = bookingResponse.data;
      setBooking(nextBooking);

      const sessionId = nextBooking?.session?.id;
      if (!sessionId) {
        setLiveSession(null);
        return;
      }

      const sessionResponse = await getSession(authSession.accessToken, sessionId);
      setLiveSession(sessionResponse.data);

    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not load this booking. Please try again.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [id, authSession?.accessToken]);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    void load();
  }, [load]));

  useEffect(() => {
    if (
      !booking ||
      TERMINAL_BOOKING_STATUSES.has(
        String(booking.status),
      )
    ) {
      return;
    }

    const timer =
      setInterval(
        () => void load(),
        5000,
      );

    return () =>
      clearInterval(timer);
  }, [booking?.status, load]);

  useEffect(() => {
    if (
      !id ||
      !authSession?.accessToken ||
      !booking
    ) {
      return;
    }

    const accessToken =
      authSession.accessToken;

    const status =
      String(booking.status);

    if (
      ![
        'SUBMITTED',
        'MATCHING',
        'CT_OFFERED',
        'EXPIRED',
      ].includes(status)
    ) {
      setMatchingStalled(false);
      setMatchingRemainingSeconds(
        null,
      );
      return;
    }

    let cancelled =
      false;

    async function refreshMatchingStatus() {
      try {
        const response =
          await getMatchingStatus(
            accessToken,
            id,
          );

        if (cancelled) {
          return;
        }

        setMatchingStalled(
          Boolean(
            response.data.stalled,
          ),
        );

        setMatchingRemainingSeconds(
          Number.isFinite(
            response.data.remainingSeconds,
          )
            ? response.data.remainingSeconds
            : null,
        );

        if (
          response.data.status !==
          booking.status
        ) {
          await load();
        }
      } catch {
        /*
         * Booking polling remains authoritative.
         * Matching-status enrichment must not replace
         * the booking with an error state.
         */
      }
    }

    void refreshMatchingStatus();

    const timer =
      setInterval(
        () => {
          void refreshMatchingStatus();
        },
        5000,
      );

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    authSession?.accessToken,
    booking?.status,
    id,
    load,
  ]);

  const assignment =
    booking?.assignments?.find?.(
      (item: any) =>
        [
          'ACCEPTED',
          'CONFIRMED',
          'ACTIVE',
        ].includes(
          String(item.status),
        ),
    ) ?? null;

  const caretakerName = useMemo(() => {
    const first = assignment?.caretaker?.firstName?.trim();
    const lastInitial = assignment?.caretaker?.lastInitial?.trim();
    if (!first) return 'Your caretaker';
    return `${first}${lastInitial ? ` ${lastInitial}` : ''}`;
  }, [assignment]);

  async function retrySearch() {
    if (
      !authSession?.accessToken ||
      !id ||
      retryingMatching
    ) {
      return;
    }

    setRetryingMatching(true);
    setError('');

    try {
      await retryBookingMatching(
        authSession.accessToken,
        id,
      );

      setMatchingStalled(false);
      setMatchingRemainingSeconds(
        null,
      );

      await load();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not restart the search. Please try again.',
        ),
      );
    } finally {
      setRetryingMatching(false);
    }
  }

  function scheduleInstead() {
    if (!id) return;
    router.push({
      pathname: '/(client)/booking/schedule',
      params: { sourceBookingId: id },
    } as any);
  }

  function requestCancel() {
    if (!authSession?.accessToken || !id) return;
    setCancelReason('');
    setError('');
    setCancelOpen(true);
  }

  async function submitCancellation() {
    if (!authSession?.accessToken || !id || cancelBusy) return;
    const value = cancelReason.trim();
    if (value.length < 3) {
      setError('Please enter a cancellation reason of at least 3 characters.');
      return;
    }
    setCancelBusy(true);
    setError('');
    try {
      await cancelBooking(authSession.accessToken, id, value);
      setCancelOpen(false);
      router.canGoBack()
              ? router.replace('/(client)/activity' as any)
              : router.replace('/(client)/activity' as any);
    } catch (e: unknown) {
      setError(getUserErrorMessage(
        e,
        'We could not cancel this booking. Please try again.',
      ));
    } finally {
      setCancelBusy(false);
    }
  }

  async function acceptUpdatedQuote() {
    if (!authSession?.accessToken || !id || confirmingQuote) return;
    setConfirmingQuote(true);
    setError('');
    try {
      await confirmBooking(authSession.accessToken, id);
      await load();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not confirm the updated price. Please review it and try again.',
        ),
      );
    } finally {
      setConfirmingQuote(false);
    }
  }

  async function callCaretaker() {
    if (!authSession?.accessToken || !id || busy) return;

    try {
      setBusy(true);
      setError('');

      const response = await getCaretakerCallAction(
        authSession.accessToken,
        id,
      );

      /*
       * Sensitive transient value: never render, persist, log, copy,
       * or send this URI to analytics.
       */
      const dialUri = response.data.dialUri;
      if (!dialUri.startsWith('tel:')) {
        setError('Calling is not available right now. Please try again shortly.');
        return;
      }

      const supported = await Linking.canOpenURL(dialUri);
      if (!supported) {
        setError('Your device cannot open the phone app right now.');
        return;
      }

      await Linking.openURL(dialUri);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not open the call. Please try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function showStartPin() {
    if (!authSession?.accessToken || !liveSession || busy) return;

    try {
      setBusy(true);
      setError('');
      const response = await issueSessionStartPin(
        authSession.accessToken,
        liveSession.id,
      );
      setStartPin(response.data.pin);
      setPinExpiresAt(response.data.expiresAt);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not get your verification code. Please try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmCompletion() {
    if (!authSession?.accessToken || !liveSession || busy) return;

    try {
      setBusy(true);
      setError('');
      await confirmSessionCompletion(authSession.accessToken, liveSession.id);
      await load();
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not confirm completion. Please try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.primary} />
        <Text style={styles.loadingText}>Loading your booking…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader
        title={booking?.publicCode || 'Booking'}
        subtitle="Your care booking and session details."
        backTo="/(client)/activity"
      />

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      {booking ? (
        <>
          <CareDetailsCard booking={booking} liveSession={liveSession} />

          <Card>
            <Label>Status</Label>
            <Text style={styles.status}>{bookingStatusLabel(booking.status)}</Text>

            {booking.pricingSnapshot?.finalAmount != null ? (
              <>
                <Label>
                  {liveSession?.actualWorkedSeconds != null
                    ? 'Final amount due'
                    : 'Estimated total'}
                </Label>
                <Text style={styles.amount}>
                  {formatMoney(
                    liveSession?.actualWorkedSeconds != null &&
                    liveSession.billing?.expectedAmount != null
                      ? Number(liveSession.billing.expectedAmount)
                      : Number(booking.pricingSnapshot.finalAmount),
                    liveSession?.billing?.currency ??
                      booking.pricingSnapshot.currency,
                  )}
                </Text>
                {liveSession?.actualWorkedSeconds != null &&
                liveSession.billing?.estimatedAmount != null ? (
                  <Text style={styles.small}>
                    Original estimate: {formatMoney(
                      Number(liveSession.billing.estimatedAmount),
                      liveSession.billing.currency,
                    )}
                  </Text>
                ) : null}
              </>
            ) : null}
          </Card>

          {!assignment && booking.status === 'SCHEDULED' ? (
            <Card>
              <Text style={styles.cardTitle}>Scheduled session</Text>
              <Text style={styles.body}>
                Caretake will begin finding a caretaker 48 hours before the session.
              </Text>
              <Text style={styles.body}>
                You can change the scheduled time until matching begins.
              </Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(client)/booking/schedule',
                    params: { editBookingId: id },
                  } as any)
                }
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Edit Schedule</Text>
              </Pressable>
            </Card>
          ) : null}

          {!assignment && ['QUOTED', 'AWAITING_CLIENT_CONFIRMATION'].includes(String(booking.status)) ? (
            <Card>
              <Text style={styles.cardTitle}>Review updated price</Text>
              <Text style={styles.body}>
                The next available caretaker is farther away, so the transport amount has changed. Review the new total before continuing.
              </Text>
              {booking.pricingSnapshot?.finalAmount != null ? (
                <Text style={styles.amount}>
                  {formatMoney(
                    Number(booking.pricingSnapshot.finalAmount),
                    booking.pricingSnapshot.currency,
                  )}
                </Text>
              ) : null}
              <Pressable
                disabled={confirmingQuote}
                onPress={() => void acceptUpdatedQuote()}
                style={[styles.primaryButton, confirmingQuote && { opacity: 0.6 }]}
              >
                {confirmingQuote ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryButtonText}>Accept Updated Price</Text>
                )}
              </Pressable>
            </Card>
          ) : !assignment && ['SUBMITTED', 'MATCHING', 'CT_OFFERED', 'EXPIRED'].includes(
              String(booking.status),
            ) ? (
            <Card>
              <Text style={styles.cardTitle}>
                {matchingStalled ? 'No caretaker found in this search' : 'Finding your caretaker'}
              </Text>
              <Text style={styles.body}>
                {matchingStalled
                  ? 'We could not find an available caretaker in this 5-minute search. You can retry, schedule another time, or cancel.'
                  : 'We are checking eligible nearby caretakers for this booking.'}
              </Text>
              {matchingStalled ? (
                <Text style={styles.small}>
                  Retrying starts a fresh search cycle. A previously checked caretaker may be considered again if their availability changed, while CareTake also checks other eligible nearby caretakers.
                </Text>
              ) : null}
              {!matchingStalled ? (
                <>
                  <ActivityIndicator
                    style={styles.inlineLoader}
                    color={theme.colors.primary}
                  />

                  {matchingRemainingSeconds != null ? (
                    <Text style={styles.small}>
                      Search time remaining: {Math.ceil(matchingRemainingSeconds / 60)} min
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Retry Matching"
                    disabled={
                      typeof retryingMatching !== 'undefined'
                        ? retryingMatching
                        : false
                    }
                    onPress={() => void retrySearch()}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>
                      Retry Matching
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={scheduleInstead}
                    style={styles.secondaryButton}
                    accessibilityRole="button"
                    accessibilityLabel="Schedule Instead"
                  >
                    <Text style={styles.secondaryButtonText}>
                      Schedule Instead
                    </Text>
                  </Pressable>
                </>
              )}

              <Text style={styles.small}>
                You can cancel while CareTake is still finding a caretaker.
              </Text>

              <Pressable
                onPress={requestCancel}
                style={styles.secondaryButton}
                accessibilityRole="button"
                accessibilityLabel="Cancel Care"
              >
                <Text style={styles.secondaryButtonText}>
                  Cancel Care
                </Text>
              </Pressable>
            </Card>
          ) : null}

          {assignment ? (
            <Card>
              <Text style={styles.cardTitle}>Caretaker assigned</Text>
              <Text style={styles.person}>{caretakerName}</Text>
              <Text style={styles.body}>
                Your caretaker has accepted this care request. Keep the verification code private until the caretaker has arrived.
              </Text>
              {assignment?.caretaker?.qualification ? <Text style={styles.small}>Qualification: {assignment.caretaker.qualification}</Text> : null}
              {assignment?.caretaker?.rating != null ? <Text style={styles.small}>Rating: {Number(assignment.caretaker.rating).toFixed(1)}</Text> : null}

              {['CT_MATCHED', 'AWAITING_CLIENT_CODE', 'CONFIRMED', 'CT_EN_ROUTE', 'CT_ARRIVED', 'IN_PROGRESS'].includes(
                String(liveSession?.status ?? booking.status),
              ) ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Call Caretaker" onPress={() => void callCaretaker()} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Call Caretaker</Text>
                </Pressable>
              ) : null}
            </Card>
          ) : null}

          {assignment &&
          ![
            'IN_PROGRESS',
            'COMPLETION_REQUESTED',
            'COMPLETION_CONFIRMED',
            'COMPLETED',
            'COMPLETED_AUTO',
            'CANCELLED',
          ].includes(
            String(
              liveSession?.status ?? '',
            ),
          ) ? (
            <Card>
              <Text style={styles.cardTitle}>
                Booking options
              </Text>

              <Text style={styles.body}>
                You can cancel this booking until care has started.
              </Text>

              <Pressable
                onPress={requestCancel}
                style={styles.secondaryButton}
                accessibilityRole="button"
                accessibilityLabel="Cancel Care"
              >
                <Text style={styles.secondaryButtonText}>
                  Cancel Care
                </Text>
              </Pressable>
            </Card>
          ) : null}

          {['INCIDENT_REVIEW', 'DISPUTED'].includes(String(booking.status)) ? (
            <Card>
              <Text style={styles.cardTitle}>Problem under review</Text>
              <Text style={styles.body}>
                Caretake is reviewing the reported problem. Completion and payment closure stay paused until the issue is resolved.
              </Text>
            </Card>
          ) : null}

          {liveSession ? (
            <ActiveCareWorkspace
              session={liveSession}
              caretakerName={caretakerName}
              caretakerPhoto={
                assignment?.caretaker
                  ?.profilePhoto ?? null
              }
              busy={busy}
              startPin={startPin}
              pinExpiresAt={pinExpiresAt}
              onCallCaretaker={() =>
                void callCaretaker()
              }
              onShowStartPin={() =>
                void showStartPin()
              }
              onManageActivities={() =>
                router.push({
                  pathname:
                    '/(client)/booking/manage-activities',
                  params: {
                    sessionId:
                      liveSession.id,
                  },
                } as any)
              }
              onReportProblem={() =>
                router.push({
                  pathname:
                    '/(client)/booking/report-problem',
                  params: {
                    sessionId:
                      liveSession.id,
                    bookingId: id,
                  },
                } as any)
              }
              onConfirmCompletion={() =>
                void confirmCompletion()
              }
            />
          ) : null}

          {liveSession?.status === 'COMPLETED' ? (
            <Card>
              <Text style={styles.cardTitle}>How was your caretaker?</Text>
              {feedbackSubmitted ? (
                <Text style={styles.body}>Thanks for your feedback. Your rating helps CareTake maintain care quality.</Text>
              ) : (
                <>
                  <Text style={styles.body}>Rate this completed care. You can also leave an optional comment.</Text>
                  <View style={styles.feedbackStars}>
                    {[1, 2, 3, 4, 5].map(value => (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityLabel={`Rate ${value} out of 5`}
                        onPress={() => setFeedbackRating(value)}
                        style={[styles.feedbackStar, feedbackRating === value && styles.feedbackStarSelected]}
                      >
                        <Text style={[styles.feedbackStarText, feedbackRating === value && styles.feedbackStarTextSelected]}>{value}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={feedbackComment}
                    onChangeText={setFeedbackComment}
                    placeholder="Optional comment"
                    multiline
                    maxLength={2000}
                    style={styles.feedbackInput}
                  />
                  {feedbackError ? <Text style={styles.feedbackError}>{feedbackError}</Text> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Submit caretaker feedback"
                    disabled={feedbackBusy || feedbackRating === 0}
                    onPress={() => void submitFeedback()}
                    style={[styles.primaryButton, (feedbackBusy || feedbackRating === 0) && styles.feedbackDisabled]}
                  >
                    {feedbackBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Submit feedback</Text>}
                  </Pressable>
                </>
              )}
            </Card>
          ) : null}

          {(
            booking.status === 'CANCELLED' ||
            (
              booking.status === 'EXPIRED' &&
              !matchingStalled
            )
          ) ? (
            <Card>
              <Text style={styles.cardTitle}>{booking.status === 'CANCELLED' ? 'Booking cancelled' : 'Booking closed'}</Text>
              <Text style={styles.body}>This booking is closed. No care-session actions are available.</Text>
            </Card>
          ) : null}

          <Pressable
            onPress={() =>
              router.replace(
                '/(client)/activity' as any,
              )
            }
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              Back to Activity
            </Text>
          </Pressable>
        </>
      ) : null}
    
      <Modal
        visible={cancelOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !cancelBusy && setCancelOpen(false)}
      >
        <View style={styles.cancelBackdrop}>
          <View style={styles.cancelCard}>
            <Text style={styles.cancelTitle}>Cancel Booking</Text>
            <Text style={styles.bodyText}>
              Tell us why you are cancelling. This booking will end immediately and the reason will be saved with the booking.
            </Text>
            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              editable={!cancelBusy}
              multiline
              maxLength={500}
              placeholder="Cancellation reason"
              placeholderTextColor={theme.colors.textSecondary}
              style={styles.cancelInput}
            />
            <View style={styles.cancelActions}>
              <Pressable
                disabled={cancelBusy}
                onPress={() => setCancelOpen(false)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Keep Booking</Text>
              </Pressable>
              <Pressable
                disabled={cancelBusy}
                onPress={() => void submitCancellation()}
                style={styles.dangerButton}
              >
                <Text style={styles.dangerButtonText}>
                  {cancelBusy ? 'Cancelling…' : 'Cancel Booking'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
</ScrollView>
  );
}

function ActivityList({ session }: { session: MobileSession }) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  if (!session.activities?.length) return null;

  return (
    <View style={styles.activities}>
      <Label>Activities</Label>
      {session.activities.map(activity => (
        <View key={activity.id} style={styles.activityRow}>
          <Text style={styles.activityTitle}>{activity.title}</Text>
          <Text style={styles.activityStatus}>{activityStatus(activity.status)}</Text>
        </View>
      ))}
    </View>
  );
}

function careServiceLabel(value?: string | null) {
  if (!value) return 'Care';
  return value.toLowerCase().split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function careDurationLabel(booking: any, session: MobileSession | null) {
  const explicit = Number(
    booking?.requestedDurationMinutes ??
    booking?.durationMinutes ??
    session?.booking?.pricingSnapshot?.durationMinutes,
  );
  if (Number.isFinite(explicit) && explicit > 0) {
    if (explicit % 60 === 0) {
      const hours = explicit / 60;
      return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    }
    const h = Math.floor(explicit / 60);
    const m = explicit % 60;
    return h ? `${h}h ${m}m` : `${m} min`;
  }
  if (session?.scheduledStartAt && session?.scheduledEndAt) {
    const minutes = Math.max(0, Math.round(
      (new Date(session.scheduledEndAt).getTime() - new Date(session.scheduledStartAt).getTime()) / 60000,
    ));
    if (minutes % 60 === 0 && minutes > 0) {
      const hours = minutes / 60;
      return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    }
    if (minutes > 0) return `${minutes} min`;
  }
  return 'Duration pending';
}

function durationFromSeconds(seconds: number) {
  const total = Math.max(0, Math.ceil(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h}h ${m}m` : `${m} min`;
}

function careDateTime(value?: string | null) {
  if (!value) return 'Time pending';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time pending';
  return date.toLocaleString([], {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

function CareDetailsCard({ booking, liveSession }: { booking: any; liveSession: MobileSession | null }) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const startAt = liveSession?.scheduledStartAt ?? booking?.requestedStartAt;
  const recipient = booking?.careRecipient
    ? [booking.careRecipient.firstName, booking.careRecipient.lastName].filter(Boolean).join(' ')
    : booking?.recipient?.name ?? null;
  const location =
    booking?.serviceLocation?.label ||
    booking?.serviceLocation?.addressText ||
    liveSession?.booking?.serviceLocation?.label ||
    liveSession?.booking?.serviceLocation?.addressText ||
    'Location pending';

  return (
    <View style={styles.careDetailsCard}>
      <Text style={styles.careDetailsEyebrow}>CARE DETAILS</Text>
      <Text style={styles.careDetailsTitle}>
        {careServiceLabel(booking?.serviceType ?? liveSession?.booking?.serviceType)}
      </Text>
      <Text style={styles.careDetailsLine}>
        Requested: {careDurationLabel(booking, liveSession)} · estimate basis
      </Text>
      {liveSession?.actualWorkedSeconds != null ? (
        <>
          <Text style={styles.careDetailsLine}>
            Actual care: {durationFromSeconds(liveSession.actualWorkedSeconds)} · final charge basis
          </Text>
          {liveSession.billing?.expectedAmount != null ? (
            <Text style={styles.careDetailsLine}>
              Final amount due: {formatMoney(
                liveSession.billing.expectedAmount,
                liveSession.billing.currency,
              )}
            </Text>
          ) : null}
        </>
      ) : liveSession?.startedAt ? (
        <Text style={styles.careDetailsLine}>Actual care: in progress</Text>
      ) : null}
      <Text style={styles.careDetailsLine}>{careDateTime(startAt)}</Text>
      <Text style={styles.careDetailsLine}>
        {[recipient, location].filter(Boolean).join(' · ')}
      </Text>
      {booking?.publicCode ? (
        <Text style={styles.careDetailsCode}>{booking.publicCode}</Text>
      ) : null}
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  return <View style={styles.card}>{children}</View>;
}

function Label({ children }: { children: React.ReactNode }) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  return <Text style={styles.label}>{children}</Text>;
}

function friendlyStatus(value: unknown) {
  const text = String(value ?? '').replaceAll('_', ' ').toLowerCase();
  return text ? text.replace(/\b\w/g, char => char.toUpperCase()) : 'Pending';
}

function activityStatus(value: string) {
  switch (value) {
    case 'COMPLETED': return 'Completed';
    case 'CANNOT_PERFORM': return 'Could not be completed';
    case 'REQUIRES_REVIEW': return 'Needs review';
    case 'REMOVED': return 'Removed';
    case 'IN_PROGRESS': return 'In progress';
    default: return 'Not started';
  }
}

function formatMoney(amount: number, currency = 'UGX') {
  return `${currency || 'UGX'} ${Math.max(0, Math.round(amount)).toLocaleString()}`;
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  feedbackStars: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 12 },
  feedbackStar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'theme.colors.border' },
  feedbackStarSelected: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  feedbackStarText: { fontSize: 16, fontWeight: '700', color: 'theme.colors.textSecondary' },
  feedbackStarTextSelected: { color:theme.colors.textInverse },
  feedbackInput: { minHeight: 88, borderWidth: 1, borderColor: 'theme.colors.border', borderRadius: 12, padding: 12, textAlignVertical: 'top', marginBottom: 10 },
  feedbackError: { color: 'theme.colors.danger', marginBottom: 8 },
  feedbackDisabled: { opacity: 0.5 },

  bodyText: {...careTypography.body, color: theme.colors.textSecondary},
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingBottom: 120 },
  center: {
    flex: 1,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {...careTypography.body, color: theme.colors.textSecondary},
  careDetailsCard: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primarySoft,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  careDetailsEyebrow: {...careTypography.label, color: theme.colors.primary},
  careDetailsTitle: {...careTypography.headline, marginTop: 5, color: theme.colors.text},
  careDetailsLine: {...careTypography.body, marginTop: 4, color: theme.colors.textSecondary},
  careDetailsCode: {...careTypography.caption, marginTop: 7, color: theme.colors.textSecondary},

  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardTitle: {...careTypography.headline, color: theme.colors.text},
  label: {
    ...careTypography.label,
    color: theme.colors.textTertiary,
    textTransform: 'uppercase',
    marginTop: 10,
  },
  status: {...careTypography.label, color: theme.colors.primary, marginTop: 4},
  sessionStatus: {...careTypography.label, color: theme.colors.primary, marginTop: 6},
  amount: {...careTypography.headline, color: theme.colors.text, marginTop: 4},
  body: {...careTypography.body, color: theme.colors.textSecondary, marginTop: 8},
  person: {...careTypography.body, color: theme.colors.text, marginTop: 12},
  notice: {
    ...careTypography.body,
    color: theme.colors.primary,
    backgroundColor: theme.colors.primarySoft,
    padding: 12,
    borderRadius: theme.radius.md,
    marginTop: 14,
  },
  inlineLoader: { marginTop: 18 },
  errorBox: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 12,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.dangerSoft,
  },
  error: {...careTypography.body, color: theme.colors.danger},
  primaryButton: {
    minHeight: 50,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingHorizontal: 16,
  },
  primaryButtonText: {...careTypography.button, color:theme.colors.textInverse, textAlign: 'center'},
  secondaryButton: {
    marginHorizontal: 20,
    minHeight: 50,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {...careTypography.button, color: theme.colors.primary},
  pinPanel: {
    marginTop: 16,
    padding: 16,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.warningSoft,
  },
  pinWarning: {...careTypography.body, color: theme.colors.text},
  pin: {
    ...careTypography.body,
    color: theme.colors.text,
    textAlign: 'center',
    marginTop: 16,
  },
  small: {...careTypography.caption, color: theme.colors.textSecondary, marginTop: 10},
  completionPanel: { marginTop: 14 },
  activities: { marginTop: 12 },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  activityTitle: {...careTypography.headline, flex: 1, color: theme.colors.text},
  activityStatus: {...careTypography.label, color: theme.colors.textSecondary},
  successBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.successSoft,
  },
  successTitle: {...careTypography.headline, color: theme.colors.success},
  successText: {...careTypography.body, color: theme.colors.success},

  cancelBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(21,21,33,0.35)',
    justifyContent: 'center',
    padding: 20,
  },
  cancelCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 18,
    gap: 14,
  },
  cancelTitle: {...careTypography.headline, color: theme.colors.text},
  cancelInput: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 14,
    padding: 14,
    color: theme.colors.text,
    backgroundColor: theme.colors.background,
    textAlignVertical: 'top',
  },
  cancelActions: { gap: 10 },
  dangerButton: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.danger,
  },
  dangerButtonText: {...careTypography.button, color:theme.colors.textInverse},
}); }