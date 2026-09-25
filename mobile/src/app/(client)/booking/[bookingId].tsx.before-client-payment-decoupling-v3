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

import { useAuth } from '@/context/auth-context';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { mobileTheme as theme } from '@/design';
import { cancelBooking, confirmBooking, getBooking, getCaretakerCallAction, getMatchingStatus, retryBookingMatching } from '@/lib/booking-api';
import {
  confirmSessionCompletion,
  getSession,
  issueSessionStartPin,
  type MobileSession,
} from '@/lib/session-api';
import {
  listPhysicalPayments,
  type PhysicalPayment,
} from '@/lib/finance-api';
import { getUserErrorMessage } from '@/lib/user-error';
import { bookingStatusLabel } from '@/features/client/booking/lifecycle';
import { ActiveCareWorkspace } from '@/features/active-care/ActiveCareWorkspace';

const TERMINAL_BOOKING_STATUSES = new Set([
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
]);

export default function BookingDetailScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const id = Array.isArray(bookingId) ? bookingId[0] : bookingId;
  const { session: authSession } = useAuth();

  const [booking, setBooking] = useState<any>(null);
  const [liveSession, setLiveSession] = useState<MobileSession | null>(null);
  const [payment, setPayment] = useState<PhysicalPayment | null>(null);
  const [startPin, setStartPin] = useState<string | null>(null);
  const [confirmingQuote, setConfirmingQuote] = useState(false);
  const [matchingStalled, setMatchingStalled] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [matchingRemainingSeconds, setMatchingRemainingSeconds] = useState<number | null>(null);
  const [pinExpiresAt, setPinExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
        setPayment(null);
        return;
      }

      const sessionResponse = await getSession(authSession.accessToken, sessionId);
      setLiveSession(sessionResponse.data);

      if (
        sessionResponse.data.status === 'COMPLETION_CONFIRMED' ||
        sessionResponse.data.status === 'COMPLETED'
      ) {
        const payments = await listPhysicalPayments();
        setPayment(
          payments.data.find(item => item.bookingId === id) ?? null,
        );
      } else {
        setPayment(null);
      }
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
    if (!booking || TERMINAL_BOOKING_STATUSES.has(String(booking.status))) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [booking?.status, load]);

  const assignment =
    booking?.assignments?.find?.((item: any) =>
      ['ACCEPTED', 'CONFIRMED', 'ACTIVE'].includes(String(item.status)),
    ) ?? booking?.assignments?.[0];

  const caretakerName = useMemo(() => {
    const first = assignment?.caretaker?.firstName?.trim();
    const lastInitial = assignment?.caretaker?.lastInitial?.trim();
    if (!first) return 'Your caretaker';
    return `${first}${lastInitial ? ` ${lastInitial}` : ''}`;
  }, [assignment]);

  async function retrySearch() {
    if (!authSession?.accessToken || !id) return;
    setError('');
    try {
      await retryBookingMatching(authSession.accessToken, id);
      setMatchingStalled(false);
      await load();
    } catch (e: unknown) {
      setError(getUserErrorMessage(e, 'We could not restart the search. Please try again.'));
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
      router.replace('/(client)/home' as any);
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
      />

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      {booking ? (
        <>
          <Card>
            <Label>Status</Label>
            <Text style={styles.status}>{bookingStatusLabel(booking.status)}</Text>

            {booking.pricingSnapshot?.finalAmount != null ? (
              <>
                <Label>Confirmed total</Label>
                <Text style={styles.amount}>
                  {formatMoney(
                    Number(booking.pricingSnapshot.finalAmount),
                    booking.pricingSnapshot.currency,
                  )}
                </Text>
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
          ) : !assignment && ['SUBMITTED', 'MATCHING', 'CT_OFFERED'].includes(String(booking.status)) ? (
            <Card>
              <Text style={styles.cardTitle}>
                {matchingStalled ? 'No caretaker found in this search' : 'Finding your caretaker'}
              </Text>
              <Text style={styles.body}>
                {matchingStalled
                  ? 'We could not find an available caretaker in this 5-minute search. Your booking has not been cancelled.'
                  : 'We are checking eligible nearby caretakers for this booking.'}
              </Text>
              {!matchingStalled ? (
                <>
                  <ActivityIndicator style={styles.inlineLoader} color={theme.colors.primary} />
                  {matchingRemainingSeconds != null ? (
                    <Text style={styles.small}>
                      Search time remaining: {Math.ceil(matchingRemainingSeconds / 60)} min
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel="Retry Search" onPress={() => void retrySearch()} style={styles.primaryButton}>
                    <Text style={styles.primaryButtonText}>Retry Search</Text>
                  </Pressable>
                  <Pressable onPress={scheduleInstead} style={styles.secondaryButton} accessibilityRole="button" accessibilityLabel="Schedule Instead">
                    <Text style={styles.secondaryButtonText}>Schedule Instead</Text>
                  </Pressable>
                  <Pressable onPress={requestCancel} style={styles.secondaryButton} accessibilityRole="button" accessibilityLabel="Cancel Booking">
                    <Text style={styles.secondaryButtonText}>Cancel Booking</Text>
                  </Pressable>
                </>
              )}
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

          {['CANCELLED', 'EXPIRED'].includes(String(booking.status)) ? (
            <Card>
              <Text style={styles.cardTitle}>{booking.status === 'CANCELLED' ? 'Booking cancelled' : 'Booking closed'}</Text>
              <Text style={styles.body}>This booking is closed. No care-session actions are available.</Text>
            </Card>
          ) : null}

          <Pressable
            onPress={() =>
              router.replace(
                liveSession?.status === 'COMPLETED' ||
                TERMINAL_BOOKING_STATUSES.has(String(booking.status))
                  ? '/(client)/activity'
                  : '/(client)/home',
              )
            }
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              {liveSession?.status === 'COMPLETED' || TERMINAL_BOOKING_STATUSES.has(String(booking.status)) ? 'Back to Activity' : 'Back to Home'}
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

function Card({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Label({ children }: { children: React.ReactNode }) {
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

const styles = StyleSheet.create({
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
  primaryButtonText: {...careTypography.button, color: '#FFFFFF', textAlign: 'center'},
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
  paymentAmount: {...careTypography.headline, color: theme.colors.text, marginTop: 14},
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
  dangerButtonText: {...careTypography.button, color: '#fff'},
});
