import {
  useCallback,
  useEffect,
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

import { useFocusEffect } from 'expo-router';

import { SafeAreaView } from
  'react-native-safe-area-context';

import { CaretakeLogo } from
  '@/components/caretake-logo';

import { useAuth } from
  '@/context/auth-context';

import {
  acceptCaretakerOffer,
  declineCaretakerOffer,
  listCaretakerOffers,
  type CaretakerAssignmentOffer,
} from '@/lib/caretaker-api';

import { theme } from '@/lib/theme';

export default function CaretakerHome() {
  const { session } = useAuth();

  const firstName =
    session?.user.firstName?.trim();

  const [offers, setOffers] = useState<
    CaretakerAssignmentOffer[]
  >([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState<string | null>(null);

  const [busyAttemptId, setBusyAttemptId] =
    useState<string | null>(null);

  const [, setClock] = useState(Date.now());

  /*
   * Refresh the clock so offer countdowns
   * update on screen.
   */
  useEffect(() => {
    const timer = setInterval(() => {
      setClock(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const loadOffers = useCallback(
    async (showLoader = false) => {
      if (!session?.accessToken) {
        setLoading(false);
        return;
      }

      if (showLoader) {
        setLoading(true);
      }

      try {
        setError(null);

        const response =
          await listCaretakerOffers(
            session.accessToken,
          );

        /*
         * The server already removes expired
         * offers. This extra check avoids
         * briefly showing one that expired
         * between API response and rendering.
         */
        const now = Date.now();

        setOffers(
          response.data.filter(
            (offer) =>
              new Date(
                offer.expiresAt,
              ).getTime() > now,
          ),
        );
      } catch (e: any) {
        setError(
          e?.message ||
            'We could not load your care requests.',
        );
      } finally {
        setLoading(false);
      }
    },
    [session?.accessToken],
  );

  useFocusEffect(
    useCallback(() => {
      void loadOffers(true);

      /*
       * Poll while this screen is active.
       * Matching remains authoritative on
       * the backend.
       */
      const timer = setInterval(() => {
        void loadOffers(false);
      }, 5000);

      return () => {
        clearInterval(timer);
      };
    }, [loadOffers]),
  );

  async function accept(
    offer: CaretakerAssignmentOffer,
  ) {
    if (
      !session?.accessToken ||
      busyAttemptId
    ) {
      return;
    }

    try {
      setBusyAttemptId(offer.id);
      setError(null);
      setMessage(null);

      await acceptCaretakerOffer(
        session.accessToken,
        offer.id,
      );

      setOffers((current) =>
        current.filter(
          (item) => item.id !== offer.id,
        ),
      );

      setMessage(
        'Care request accepted. Your session is now confirmed.',
      );

      await loadOffers(false);
    } catch (e: any) {
      setError(
        e?.message ||
          'This care request could not be accepted.',
      );

      await loadOffers(false);
    } finally {
      setBusyAttemptId(null);
    }
  }

  async function decline(
    offer: CaretakerAssignmentOffer,
  ) {
    if (
      !session?.accessToken ||
      busyAttemptId
    ) {
      return;
    }

    try {
      setBusyAttemptId(offer.id);
      setError(null);
      setMessage(null);

      await declineCaretakerOffer(
        session.accessToken,
        offer.id,
      );

      setOffers((current) =>
        current.filter(
          (item) => item.id !== offer.id,
        ),
      );

      setMessage(
        'Care request declined.',
      );

      await loadOffers(false);
    } catch (e: any) {
      setError(
        e?.message ||
          'This care request could not be declined.',
      );

      await loadOffers(false);
    } finally {
      setBusyAttemptId(null);
    }
  }

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['top']}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.greeting}>
              {firstName
                ? `Good day, ${firstName}`
                : 'Good day'}
            </Text>

            <Text style={styles.subhead}>
              Your Caretake workspace
            </Text>
          </View>

          <CaretakeLogo size={52} />
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionEyebrow}>
              CARE REQUESTS
            </Text>

            <Text style={styles.sectionTitle}>
              New requests
            </Text>
          </View>

          {offers.length > 0 ? (
            <View style={styles.countPill}>
              <Text style={styles.countText}>
                {offers.length}
              </Text>
            </View>
          ) : null}
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator
              color={theme.colors.primary}
            />

            <Text style={styles.loadingText}>
              Checking for care requests…
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>
              {error}
            </Text>

            <Pressable
              onPress={() =>
                void loadOffers(true)
              }
            >
              <Text style={styles.retry}>
                Try again
              </Text>
            </Pressable>
          </View>
        ) : null}

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>
              {message}
            </Text>
          </View>
        ) : null}

        {!loading &&
        !error &&
        offers.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Text style={styles.emptyIconText}>
                ✓
              </Text>
            </View>

            <Text style={styles.emptyTitle}>
              No new requests
            </Text>

            <Text style={styles.emptyBody}>
              New care requests offered to you
              will appear here automatically.
            </Text>
          </View>
        ) : null}

        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            offer={offer}
            busy={
              busyAttemptId === offer.id
            }
            disabled={
              busyAttemptId !== null &&
              busyAttemptId !== offer.id
            }
            onAccept={() =>
              void accept(offer)
            }
            onDecline={() =>
              void decline(offer)
            }
          />
        ))}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Today
          </Text>
        </View>

        <View style={styles.todayCard}>
          <View style={styles.todayIcon}>
            <Text style={styles.todayIconText}>
              ◷
            </Text>
          </View>

          <View style={styles.todayCopy}>
            <Text style={styles.todayTitle}>
              Your confirmed sessions
            </Text>

            <Text style={styles.todayBody}>
              Accepted care requests will appear
              in your Schedule and Active tabs.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function OfferCard({
  offer,
  busy,
  disabled,
  onAccept,
  onDecline,
}: {
  offer: CaretakerAssignmentOffer;
  busy: boolean;
  disabled: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const remaining =
    getRemainingTime(offer.expiresAt);

  const location =
    offer.booking.serviceLocation;

  const durationHours =
    offer.booking.requestedDurationMinutes /
    60;

  return (
    <View style={styles.offerCard}>
      <View style={styles.offerTop}>
        <View style={styles.offerBadge}>
          <Text style={styles.offerBadgeText}>
            NEW REQUEST
          </Text>
        </View>

        <Text style={styles.timer}>
          {remaining}
        </Text>
      </View>

      <Text style={styles.serviceTitle}>
        {serviceLabel(
          offer.booking.serviceType,
        )}
      </Text>

      <Text style={styles.bookingCode}>
        {offer.booking.publicCode}
      </Text>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>
          When
        </Text>

        <Text style={styles.detailValue}>
          {formatDateTime(
            offer.booking.requestedStartAt,
          )}
        </Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>
          Duration
        </Text>

        <Text style={styles.detailValue}>
          {formatDuration(durationHours)}
        </Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>
          Location
        </Text>

        <View style={styles.detailValueWrap}>
          <Text style={styles.detailValue}>
            {location.label ||
              location.addressText}
          </Text>

          {location.label ? (
            <Text style={styles.addressText}>
              {location.addressText}
            </Text>
          ) : null}
        </View>
      </View>

      {offer.booking.activities.length >
      0 ? (
        <View style={styles.activities}>
          <Text style={styles.activitiesTitle}>
            What you'll help with
          </Text>

          {offer.booking.activities
            .slice(0, 4)
            .map((activity) => (
              <Text
                key={activity.id}
                style={styles.activity}
              >
                • {activity.title}
              </Text>
            ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          disabled={busy || disabled}
          onPress={onDecline}
          style={({ pressed }) => [
            styles.declineButton,
            pressed &&
              !disabled &&
              styles.pressed,
            (busy || disabled) &&
              styles.disabled,
          ]}
        >
          <Text style={styles.declineText}>
            Decline
          </Text>
        </Pressable>

        <Pressable
          disabled={busy || disabled}
          onPress={onAccept}
          style={({ pressed }) => [
            styles.acceptButton,
            pressed &&
              !disabled &&
              styles.pressed,
            (busy || disabled) &&
              styles.disabled,
          ]}
        >
          {busy ? (
            <ActivityIndicator
              color={theme.colors.midnight}
            />
          ) : (
            <Text style={styles.acceptText}>
              Accept request
            </Text>
          )}
        </Pressable>
      </View>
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
      return 'Care request';
  }
}

function formatDateTime(value: string) {
  const date = new Date(value);

  return date.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDuration(hours: number) {
  if (Number.isInteger(hours)) {
    return `${hours} ${
      hours === 1 ? 'hour' : 'hours'
    }`;
  }

  const wholeHours = Math.floor(hours);

  const minutes = Math.round(
    (hours - wholeHours) * 60,
  );

  if (wholeHours === 0) {
    return `${minutes} minutes`;
  }

  return `${wholeHours}h ${minutes}m`;
}

function getRemainingTime(
  expiresAt: string,
) {
  const remainingMs =
    new Date(expiresAt).getTime() -
    Date.now();

  if (remainingMs <= 0) {
    return 'Expired';
  }

  const totalSeconds = Math.ceil(
    remainingMs / 1000,
  );

  const minutes = Math.floor(
    totalSeconds / 60,
  );

  const seconds =
    totalSeconds % 60;

  if (minutes >= 60) {
    const hours = Math.floor(
      minutes / 60,
    );

    const remainingMinutes =
      minutes % 60;

    return `${hours}h ${remainingMinutes}m left`;
  }

  return `${minutes}:${String(
    seconds,
  ).padStart(2, '0')} left`;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.midnight,
  },

  content: {
    paddingHorizontal: 18,
    paddingBottom: 30,
  },

  header: {
    paddingTop: 8,
    paddingBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  headerCopy: {
    flex: 1,
    paddingRight: 14,
  },

  greeting: {
    color: theme.colors.white,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },

  subhead: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 13,
  },

  sectionHeader: {
    marginTop: 8,
    marginBottom: 12,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  sectionEyebrow: {
    color: theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },

  sectionTitle: {
    marginTop: 4,
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },

  countPill: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 9,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(35,169,189,0.14)',
    borderWidth: 1,
    borderColor:
      'rgba(75,196,214,0.35)',
  },

  countText: {
    color: theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '900',
  },

  loadingBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },

  loadingText: {
    marginTop: 9,
    color: theme.colors.muted,
    fontSize: 12,
  },

  errorBox: {
    marginBottom: 12,
    padding: 15,
    borderRadius: 16,
    backgroundColor:
      'rgba(231,76,60,0.08)',
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,0.40)',
  },

  errorText: {
    color: '#FF9C91',
    fontSize: 12,
    lineHeight: 18,
  },

  retry: {
    marginTop: 9,
    color: theme.colors.primaryLight,
    fontWeight: '800',
    fontSize: 12,
  },

  successBox: {
    marginBottom: 12,
    padding: 15,
    borderRadius: 16,
    backgroundColor:
      'rgba(46,204,113,0.08)',
    borderWidth: 1,
    borderColor:
      'rgba(46,204,113,0.35)',
  },

  successText: {
    color: '#A9F4C8',
    fontSize: 12,
    lineHeight: 18,
  },

  emptyCard: {
    minHeight: 165,
    padding: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(35,169,189,0.10)',
  },

  emptyIconText: {
    color: theme.colors.primaryLight,
    fontSize: 21,
    fontWeight: '900',
  },

  emptyTitle: {
    marginTop: 12,
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },

  emptyBody: {
    marginTop: 6,
    maxWidth: 280,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },

  offerCard: {
    marginBottom: 14,
    padding: 18,
    borderRadius: 22,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.primaryDark,
  },

  offerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  offerBadge: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor:
      'rgba(35,169,189,0.12)',
  },

  offerBadgeText: {
    color: theme.colors.primaryLight,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.1,
  },

  timer: {
    color: theme.colors.warning,
    fontSize: 12,
    fontWeight: '900',
  },

  serviceTitle: {
    marginTop: 15,
    color: theme.colors.white,
    fontSize: 21,
    fontWeight: '800',
  },

  bookingCode: {
    marginTop: 4,
    marginBottom: 16,
    color: theme.colors.muted,
    fontSize: 11,
  },

  detailRow: {
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.divider,
  },

  detailLabel: {
    width: 75,
    color: theme.colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },

  detailValueWrap: {
    flex: 1,
  },

  detailValue: {
    flex: 1,
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },

  addressText: {
    marginTop: 3,
    color: theme.colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },

  activities: {
    marginTop: 14,
    padding: 14,
    borderRadius: 15,
    backgroundColor: theme.colors.card,
  },

  activitiesTitle: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '800',
  },

  activity: {
    marginTop: 7,
    color: theme.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },

  actions: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
  },

  declineButton: {
    flex: 0.85,
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  declineText: {
    color: theme.colors.textSecondary,
    fontSize: 13,
    fontWeight: '800',
  },

  acceptButton: {
    flex: 1.4,
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },

  acceptText: {
    color: theme.colors.midnight,
    fontSize: 13,
    fontWeight: '900',
  },

  disabled: {
    opacity: 0.5,
  },

  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },

  todayCard: {
    minHeight: 98,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 20,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  todayIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      'rgba(35,169,189,0.12)',
  },

  todayIconText: {
    color: theme.colors.primaryLight,
    fontSize: 22,
    fontWeight: '800',
  },

  todayCopy: {
    flex: 1,
    marginLeft: 14,
  },

  todayTitle: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },

  todayBody: {
    marginTop: 5,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
});