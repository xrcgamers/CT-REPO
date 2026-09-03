import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { getBooking } from '@/lib/booking-api';
import { theme } from '@/lib/theme';

type BookingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'MATCHING'
  | 'AWAITING_CLIENT_CONFIRMATION'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

interface BookingStatusResponse {
  success: true;
  data: {
    id: string;
    publicCode: string;
    status: BookingStatus;
    confirmedAt?: string | null;

    assignments?: Array<{
      id: string;
      caretakerId: string;
      status: string;
      scheduledStartAt: string;
      scheduledEndAt: string;
    }>;

    session?: {
      id: string;
      publicCode: string;
      status: string;
      scheduledStartAt: string;
      startedAt?: string | null;
      completedAt?: string | null;
    } | null;
  };
}

export default function BookingSuccessScreen() {
  const { bookingId } =
    useLocalSearchParams<{ bookingId?: string }>();

  const { session } = useAuth();

  const [booking, setBooking] =
    useState<BookingStatusResponse['data'] | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    if (!bookingId || !session?.accessToken) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function load() {
      try {
        setError(null);

        const response =
          await getBooking(
            session!.accessToken,
            bookingId!,
          );

        if (cancelled) return;

        setBooking(response.data);
        setLoading(false);

        if (
          response.data.status === 'SUBMITTED' ||
          response.data.status === 'MATCHING'
        ) {
          timer = setTimeout(load, 4000);
        }
      } catch (e: any) {
        if (cancelled) return;

        setLoading(false);

        setError(
          e?.message ||
            'We could not check this booking right now.',
        );

        timer = setTimeout(load, 5000);
      }
    }

    void load();

    return () => {
      cancelled = true;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [
    bookingId,
    session?.accessToken,
  ]);

  const status =
    booking?.status ?? 'SUBMITTED';

  const isSearching =
    status === 'SUBMITTED' ||
    status === 'MATCHING';

  const isConfirmed =
    status === 'CONFIRMED';

  const isCancelled =
    status === 'CANCELLED';

  const isExpired =
    status === 'EXPIRED';

  let title = 'Booking submitted';
  let message =
    'Caretake received your request.';

  if (status === 'SUBMITTED') {
    title = 'Starting your search…';
    message =
      'We’re preparing your request and looking for an available caretaker.';
  }

  if (status === 'MATCHING') {
    title = 'Finding your caretaker…';
    message =
      'We’re checking available caretakers for your request. You don’t need to keep this screen open.';
  }

  if (status === 'CONFIRMED') {
    title = 'Your caretaker is confirmed';
    message =
      'Your booking is confirmed and your care session is being prepared.';
  }

  if (status === 'IN_PROGRESS') {
    title = 'Care is in progress';
    message =
      'Your session has started.';
  }

  if (status === 'COMPLETED') {
    title = 'Care completed';
    message =
      'This care session has been completed.';
  }

  if (status === 'CANCELLED') {
    title = 'Booking cancelled';
    message =
      'This booking is no longer active.';
  }

  if (status === 'EXPIRED') {
    title = 'Booking expired';
    message =
      'This request is no longer active. You can create a new booking when you’re ready.';
  }

  if (!bookingId) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.screen}>
          <Text style={styles.title}>
            We couldn’t open this booking
          </Text>

          <Text style={styles.body}>
            The booking reference is missing.
          </Text>

          <Pressable
            onPress={() =>
              router.replace('/(client)/caretake')
            }
            style={styles.primary}
          >
            <Text style={styles.primaryText}>
              Back to CareTake
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <View
          style={[
            styles.statusIcon,
            isConfirmed && styles.confirmedIcon,
            (isCancelled || isExpired) &&
              styles.inactiveIcon,
          ]}
        >
          {isSearching || loading ? (
            <ActivityIndicator
              color={theme.colors.primary}
              size="large"
            />
          ) : (
            <Text style={styles.statusIconText}>
              {isConfirmed
                ? '✓'
                : isCancelled || isExpired
                  ? '!'
                  : '✓'}
            </Text>
          )}
        </View>

        <Text style={styles.title}>
          {loading
            ? 'Checking your booking…'
            : title}
        </Text>

        <Text style={styles.body}>
          {loading
            ? 'Just a moment while we get the latest status.'
            : message}
        </Text>

        {booking?.publicCode ? (
          <View style={styles.referenceCard}>
            <Text style={styles.referenceLabel}>
              Booking
            </Text>

            <Text style={styles.reference}>
              {booking.publicCode}
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.error}>
              {error}
            </Text>
          </View>
        ) : null}

        {isConfirmed && booking?.session ? (
          <Pressable
            onPress={() =>
              router.replace('/(client)/active')
            }
            style={styles.primary}
          >
            <Text style={styles.primaryText}>
              View booking
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() =>
              router.replace('/(client)/caretake')
            }
            style={styles.primary}
          >
            <Text style={styles.primaryText}>
              Back to CareTake
            </Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.midnight,
  },

  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 26,
  },

  statusIcon: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(35,169,189,.08)',
    borderWidth: 1,
    borderColor: 'rgba(35,169,189,.45)',
  },

  confirmedIcon: {
    backgroundColor: 'rgba(46,204,113,.10)',
    borderColor: 'rgba(46,204,113,.45)',
  },

  inactiveIcon: {
    backgroundColor: 'rgba(231,76,60,.08)',
    borderColor: 'rgba(231,76,60,.4)',
  },

  statusIconText: {
    color: theme.colors.success,
    fontSize: 36,
    fontWeight: '900',
  },

  title: {
    marginTop: 22,
    color: theme.colors.white,
    fontSize: 29,
    fontWeight: '800',
    textAlign: 'center',
  },

  body: {
    marginTop: 10,
    maxWidth: 390,
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },

  referenceCard: {
    marginTop: 20,
    minWidth: 180,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  referenceLabel: {
    color: theme.colors.muted,
    fontSize: 10,
    fontWeight: '700',
  },

  reference: {
    marginTop: 4,
    color: theme.colors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },

  errorBox: {
    marginTop: 18,
    maxWidth: 380,
    padding: 13,
    borderRadius: 13,
    backgroundColor: 'rgba(231,76,60,.08)',
    borderWidth: 1,
    borderColor: 'rgba(231,76,60,.4)',
  },

  error: {
    color: '#FF9C91',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },

  primary: {
    marginTop: 30,
    minHeight: 54,
    width: '100%',
    maxWidth: 380,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },

  primaryText: {
    color: theme.colors.midnight,
    fontSize: 15,
    fontWeight: '900',
  },
});