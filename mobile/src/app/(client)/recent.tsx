import {
  useCallback,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Modal,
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
  listBookings,
  type ClientBooking,
} from '@/lib/booking-api';

import { theme } from '@/lib/theme';

export default function RecentScreen() {
  const { session } = useAuth();

  const [bookings, setBookings] =
    useState<ClientBooking[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [selectedBooking, setSelectedBooking] =
    useState<ClientBooking | null>(null);

  const load = useCallback(async () => {
    if (!session?.accessToken) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response =
        await listBookings(
          session.accessToken,
        );

      setBookings(response.data);
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not load your bookings.',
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

  function openBooking(
    booking: ClientBooking,
  ) {
    setSelectedBooking(booking);
  }

  function closeBooking() {
    setSelectedBooking(null);
  }

  function openSession() {
    if (
      !selectedBooking?.session ||
      ![
        'COMPLETED',
        'COMPLETED_AUTO',
      ].includes(
        selectedBooking.session.status,
      )
    ) {
      return;
    }

    const sessionId =
      selectedBooking.session.id;

    closeBooking();

    router.push({
      pathname:
        '/(client)/session-details',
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
        <Text style={styles.title}>
          Recent
        </Text>

        <Text style={styles.subtitle}>
          Your care requests and sessions
        </Text>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator
              color={theme.colors.primary}
            />

            <Text style={styles.loadingText}>
              Loading your care…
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
        bookings.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyMark}>
              ◷
            </Text>

            <Text style={styles.emptyTitle}>
              No recent care yet
            </Text>

            <Text style={styles.emptyBody}>
              Your care requests and completed
              sessions will appear here.
            </Text>
          </View>
        ) : null}

        {bookings.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            onPress={() =>
              openBooking(booking)
            }
          />
        ))}
      </ScrollView>

      <BookingModal
        booking={selectedBooking}
        onClose={closeBooking}
        onOpenSession={openSession}
      />
    </SafeAreaView>
  );
}

function BookingCard({
  booking,
  onPress,
}: {
  booking: ClientBooking;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        styles.cardOpenable,
        pressed &&
          styles.cardPressed,
      ]}
      onPress={onPress}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardHeading}>
          <Text style={styles.service}>
            {serviceLabel(
              booking.serviceType,
            )}
          </Text>

          <Text style={styles.reference}>
            {booking.publicCode}
          </Text>
        </View>

        <View
          style={[
            styles.statusPill,
            booking.status ===
              'CONFIRMED' &&
              styles.statusConfirmed,
            booking.status ===
              'COMPLETED' &&
              styles.statusCompleted,
          ]}
        >
          <Text style={styles.statusText}>
            {statusLabel(
              booking.status,
            )}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      <Detail
        label="When"
        value={formatDateTime(
          booking.requestedStartAt,
        )}
      />

      <Detail
        label="Duration"
        value={formatDuration(
          booking.requestedDurationMinutes,
        )}
      />

      {booking.serviceLocation ? (
        <Detail
          label="Location"
          value={
            booking.serviceLocation.label ||
            booking.serviceLocation
              .addressText
          }
        />
      ) : null}

      {booking.careRecipient ? (
        <Detail
          label="For"
          value={[
            booking.careRecipient.firstName,
            booking.careRecipient.lastName,
          ]
            .filter(Boolean)
            .join(' ')}
        />
      ) : null}

      {booking.session ? (
        <View style={styles.sessionRow}>
          <Text style={styles.sessionLabel}>
            SESSION
          </Text>

          <Text style={styles.sessionValue}>
            {sessionStatusLabel(
              booking.session.status,
            )}
          </Text>
        </View>
      ) : null}

      <View style={styles.openRow}>
        <Text style={styles.openText}>
          View booking
        </Text>

        <Text style={styles.openArrow}>
          ›
        </Text>
      </View>
    </Pressable>
  );
}

function BookingModal({
  booking,
  onClose,
  onOpenSession,
}: {
  booking: ClientBooking | null;
  onClose: () => void;
  onOpenSession: () => void;
}) {
  const canOpenSession =
    !!booking?.session &&
    [
      'COMPLETED',
      'COMPLETED_AUTO',
    ].includes(
      booking.session.status,
    );

  return (
    <Modal
      visible={!!booking}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.modalBackdrop}
        onPress={onClose}
      >
        <Pressable
          style={styles.modalCard}
          onPress={(event) =>
            event.stopPropagation()
          }
        >
          {booking ? (
            <>
              <View style={styles.modalTop}>
                <View style={styles.modalHeading}>
                  <Text
                    style={styles.modalService}
                  >
                    {serviceLabel(
                      booking.serviceType,
                    )}
                  </Text>

                  <Text
                    style={styles.modalReference}
                  >
                    {booking.publicCode}
                  </Text>
                </View>

                <Pressable
                  onPress={onClose}
                  hitSlop={12}
                  style={styles.closeButton}
                >
                  <Text style={styles.closeText}>
                    ×
                  </Text>
                </Pressable>
              </View>

              <View
                style={styles.modalStatus}
              >
                <View
                  style={styles.statusDot}
                />

                <Text
                  style={
                    styles.modalStatusText
                  }
                >
                  {statusLabel(
                    booking.status,
                  )}
                </Text>
              </View>

              <View
                style={styles.modalDetails}
              >
                <Detail
                  label="When"
                  value={formatDateTime(
                    booking.requestedStartAt,
                  )}
                />

                <Detail
                  label="Duration"
                  value={formatDuration(
                    booking.requestedDurationMinutes,
                  )}
                />

                {booking.serviceLocation ? (
                  <Detail
                    label="Location"
                    value={
                      booking.serviceLocation
                        .label ||
                      booking.serviceLocation
                        .addressText
                    }
                  />
                ) : null}

                {booking.careRecipient ? (
                  <Detail
                    label="For"
                    value={[
                      booking.careRecipient
                        .firstName,
                      booking.careRecipient
                        .lastName,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  />
                ) : null}
              </View>

              <Text style={styles.modalBody}>
                {bookingStatusMessage(
                  booking.status,
                )}
              </Text>

              {canOpenSession ? (
                <Pressable
                  onPress={onOpenSession}
                  style={styles.modalPrimary}
                >
                  <Text
                    style={
                      styles.modalPrimaryText
                    }
                  >
                    Open session details
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={onClose}
                style={styles.modalSecondary}
              >
                <Text
                  style={
                    styles.modalSecondaryText
                  }
                >
                  Close
                </Text>
              </Pressable>
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>
        {label}
      </Text>

      <Text style={styles.detailValue}>
        {value}
      </Text>
    </View>
  );
}

function serviceLabel(value: string) {
  switch (value) {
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

function statusLabel(value: string) {
  switch (value) {
    case 'SUBMITTED':
      return 'Submitted';
    case 'MATCHING':
      return 'Finding caretaker';
    case 'AWAITING_CLIENT_CONFIRMATION':
      return 'Waiting for your confirmation';
    case 'CONFIRMED':
      return 'Confirmed';
    case 'IN_PROGRESS':
      return 'In progress';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    case 'EXPIRED':
      return 'Expired';
    default:
      return value
        .replaceAll('_', ' ')
        .toLowerCase();
  }
}

function bookingStatusMessage(
  value: string,
) {
  switch (value) {
    case 'SUBMITTED':
      return 'Your booking has been submitted and is waiting to enter matching.';
    case 'MATCHING':
      return 'Caretake is currently looking for an eligible caretaker for this booking.';
    case 'AWAITING_CLIENT_CONFIRMATION':
      return 'A caretaker has been matched. This booking is waiting for you to confirm the estimated total.';
    case 'CONFIRMED':
      return 'A caretaker has accepted this booking.';
    case 'IN_PROGRESS':
      return 'This care session is currently in progress.';
    case 'COMPLETED':
      return 'This booking and care session are complete.';
    case 'CANCELLED':
      return 'This booking has been cancelled.';
    case 'EXPIRED':
      return 'This booking is no longer active.';
    default:
      return `Current booking status: ${value.replaceAll('_', ' ')}.`;
  }
}

function sessionStatusLabel(
  value: string,
) {
  switch (value) {
    case 'UPCOMING':
      return 'Upcoming';
    case 'CT_EN_ROUTE':
      return 'Caretaker on the way';
    case 'CT_ARRIVED':
      return 'Caretaker arrived';
    case 'IN_PROGRESS':
      return 'Care in progress';
    case 'COMPLETION_REQUESTED':
      return 'Finishing';
    case 'COMPLETED':
    case 'COMPLETED_AUTO':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return value;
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

function formatDuration(
  minutes: number,
) {
  const hours = Math.floor(
    minutes / 60,
  );
  const remainder =
    minutes % 60;

  if (!remainder) {
    return `${hours} ${
      hours === 1
        ? 'hour'
        : 'hours'
    }`;
  }

  if (!hours) {
    return `${remainder} minutes`;
  }

  return `${hours}h ${remainder}m`;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor:
      theme.colors.midnight,
  },

  screen: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 40,
  },

  title: {
    color: theme.colors.white,
    fontSize: 28,
    fontWeight: '800',
  },

  subtitle: {
    marginTop: 5,
    marginBottom: 22,
    color: theme.colors.muted,
    fontSize: 13,
  },

  loading: {
    paddingVertical: 40,
    alignItems: 'center',
  },

  loadingText: {
    marginTop: 10,
    color: theme.colors.muted,
    fontSize: 12,
  },

  errorBox: {
    padding: 15,
    borderRadius: 16,
    backgroundColor:
      'rgba(231,76,60,.08)',
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,.4)',
  },

  errorText: {
    color: '#FF9C91',
    fontSize: 12,
  },

  retry: {
    marginTop: 9,
    color:
      theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '800',
  },

  empty: {
    minHeight: 400,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyMark: {
    color:
      theme.colors.primaryLight,
    fontSize: 36,
  },

  emptyTitle: {
    marginTop: 16,
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },

  emptyBody: {
    marginTop: 8,
    maxWidth: 300,
    color: theme.colors.muted,
    textAlign: 'center',
    lineHeight: 21,
  },

  card: {
    marginBottom: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  cardOpenable: {
    borderColor:
      'rgba(35,169,189,.45)',
  },

  cardPressed: {
    opacity: 0.72,
  },

  cardTop: {
    flexDirection: 'row',
    justifyContent:
      'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },

  cardHeading: {
    flex: 1,
  },

  service: {
    color: theme.colors.white,
    fontSize: 17,
    fontWeight: '800',
  },

  reference: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 10,
  },

  statusPill: {
    maxWidth: '48%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor:
      'rgba(35,169,189,.10)',
  },

  statusConfirmed: {
    backgroundColor:
      'rgba(46,204,113,.10)',
  },

  statusCompleted: {
    backgroundColor:
      'rgba(46,204,113,.06)',
  },

  statusText: {
    color:
      theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '800',
  },

  divider: {
    marginVertical: 15,
    height:
      StyleSheet.hairlineWidth,
    backgroundColor:
      theme.colors.divider,
  },

  detail: {
    marginBottom: 9,
    flexDirection: 'row',
  },

  detailLabel: {
    width: 75,
    color: theme.colors.muted,
    fontSize: 11,
  },

  detailValue: {
    flex: 1,
    color:
      theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },

  sessionRow: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth:
      StyleSheet.hairlineWidth,
    borderTopColor:
      theme.colors.divider,
  },

  sessionLabel: {
    color:
      theme.colors.primaryLight,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },

  sessionValue: {
    marginTop: 4,
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '700',
  },

  openRow: {
    marginTop: 14,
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
    color:
      theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '800',
  },

  openArrow: {
    color:
      theme.colors.primaryLight,
    fontSize: 22,
    lineHeight: 22,
  },

  modalBackdrop: {
    flex: 1,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(0,0,0,.68)',
  },

  modalCard: {
    width: '100%',
    maxWidth: 470,
    padding: 20,
    borderRadius: 24,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      'rgba(35,169,189,.38)',
  },

  modalTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent:
      'space-between',
  },

  modalHeading: {
    flex: 1,
  },

  modalService: {
    color: theme.colors.white,
    fontSize: 22,
    fontWeight: '900',
  },

  modalReference: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 11,
  },

  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(255,255,255,.06)',
  },

  closeText: {
    color: theme.colors.white,
    fontSize: 25,
    lineHeight: 27,
  },

  modalStatus: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },

  statusDot: {
    width: 8,
    height: 8,
    marginRight: 8,
    borderRadius: 4,
    backgroundColor:
      theme.colors.primaryLight,
  },

  modalStatusText: {
    color:
      theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '900',
  },

  modalDetails: {
    marginTop: 20,
    padding: 16,
    paddingBottom: 7,
    borderRadius: 16,
    backgroundColor:
      theme.colors.card,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  modalBody: {
    marginTop: 16,
    color:
      theme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },

  modalPrimary: {
    marginTop: 20,
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primary,
  },

  modalPrimaryText: {
    color: theme.colors.midnight,
    fontSize: 13,
    fontWeight: '900',
  },

  modalSecondary: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  modalSecondaryText: {
    color:
      theme.colors.textSecondary,
    fontSize: 13,
    fontWeight: '800',
  },
});
