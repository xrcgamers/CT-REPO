import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  getCareAgainPrefill,
} from '@/lib/care-circle-retention-api';
import type {
  CareAgainSuggestion as CareCircleCareAgainSuggestion,
} from '@/lib/care-circle-retention-api';
import {
  router,
  useFocusEffect,
} from 'expo-router';
import {
  useCallback,
  useMemo,
  useState,
  useEffect,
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
  useAuth,
} from '@/context/auth-context';
import {
  isOngoingBooking,
} from '@/features/client/booking/lifecycle';
import {
  CareStatusCard,
} from '@/features/client/home/CareStatusCard';
import {
  NearbyCaretakersSection,
} from '@/features/client/home/NearbyCaretakersSection';
import {
  RecipientQuickPicker,
} from '@/features/client/home/RecipientQuickPicker';
import {
  CareAgainSection,
} from '@/features/retention/CareAgainSection';
import {
  CareCircleInvitationsCard,
} from '@/features/care-circle/CareCircleInvitationsCard';
import {
  useClientBookingDrafts,
} from '@/features/client/drafts/ClientBookingDrafts';
import type {
  CareAgainSuggestion,
} from '@/lib/retention-api';
import {
  listBookings,
  listCareRecipients,
  type ClientBooking,
} from '@/lib/booking-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';
import type {
  CareRecipient,
} from '@/types/booking';

import { listNotifications } from '@/lib/notifications-api';
const ACTIVE_STATUSES =
  new Set([
    'MATCHING',
    'CT_OFFERED',
    'CT_MATCHED',
    'AWAITING_CLIENT_CODE',
    'CT_EN_ROUTE',
    'CT_ARRIVED',
    'IN_PROGRESS',
    'COMPLETION_PENDING',
    'COMPLETION_REQUESTED',
    'COMPLETION_CONFIRMED',
    'PAYMENT_PENDING',
    'INCIDENT_REVIEW',
    'DISPUTED',
  ]);

export default function HomeScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const {
    session,
  } = useAuth();

  const {
    createDraft,
    updateDraft,
  } = useClientBookingDrafts();

  const [recipients, setRecipients] =
    useState<CareRecipient[]>([]);

  const [bookings, setBookings] =
    useState<ClientBooking[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const load =
    useCallback(async () => {
      if (!session?.accessToken) {
        return;
      }

      setLoading(true);
      setError('');

      try {
        const [
          recipientResponse,
          bookingResponse,
        ] =
          await Promise.all([
            listCareRecipients(
              session.accessToken,
            ),
            listBookings(
              session.accessToken,
            ),
          ]);

        setRecipients(
          recipientResponse.data ??
            [],
        );

        setBookings(
          bookingResponse.data ??
            [],
        );
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not refresh your care information.',
          ),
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

  const ongoing =
    useMemo(
      () =>
        bookings
          .filter(
            isOngoingBooking,
          )
          .sort(
            (a, b) =>
              new Date(
                a.requestedStartAt,
              ).getTime() -
              new Date(
                b.requestedStartAt,
              ).getTime(),
          ),
      [bookings],
    );

  const active =
    ongoing.find(item =>
      ACTIVE_STATUSES.has(
        item.status,
      ),
    );

  const upcoming =
    ongoing.find(
      item =>
        item.id !== active?.id,
    );

  const user =
    session?.user as
      | {
          firstName?: string;
        }
      | undefined;

  function openCare(
    recipient?: CareRecipient,
  ) {
    router.push({
      pathname:
        '/(client)/care' as any,
      params: recipient
        ? {
            recipientId:
              recipient.id,
            recipientName:
              recipient.firstName,
          }
        : undefined,
    });
  }

  async function bookAgain(
    item: CareCircleCareAgainSuggestion,
  ) {
    const response =
      await getCareAgainPrefill(
        item.bookingId,
      );

    const prefill =
      response.data;

    const draft =
      createDraft(
        prefill.serviceType,
        'NOW',
      );

    updateDraft(
      draft.id,
      {
        recipientName:
          item.careRecipient
            ? [
                item.careRecipient.firstName,
                item.careRecipient.lastName,
              ]
                .filter(Boolean)
                .join(' ')
            : '',

        careRecipientId:
          prefill.careRecipientId,

        durationMinutes:
          Math.max(
            60,
            prefill.requestedDurationMinutes,
          ),

        address:
          prefill.location.addressText,

        latitude:
          prefill.location.latitude,

        longitude:
          prefill.location.longitude,

        serviceLocationId:
          undefined,

        preferredCaretakerId:
          prefill.preferredCaretakerId ??
          undefined,

        activities:
          prefill.activities.map(
            activity =>
              activity.title,
          ),

        quotedBookingId:
          undefined,

        quoteSnapshot:
          undefined,

        bookingMode: 'NOW',
        scheduledAt: null,
        step: 5,
      },
    );

    router.push({
      pathname:
        '/(client)/care' as any,
      params: {
        serviceType:
          prefill.serviceType,
        draftId:
          draft.id,
      },
    });
  }

  const [notificationUnread, setNotificationUnread] = useState(0);

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    void listNotifications(session.accessToken)
      .then(response => {
        if (!cancelled) setNotificationUnread(response.unread ?? 0);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [session?.accessToken]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={
        styles.content
      }
      showsVerticalScrollIndicator={
        false
      }
    >
      <View style={styles.hero}>
        <View style={styles.homeHeaderRow}>
          <Text style={styles.greeting}>
            {user?.firstName ? `Hi ${user.firstName}` : 'Welcome'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={notificationUnread ? `Notifications, ${notificationUnread} unread` : 'Notifications'}
            onPress={() => router.push('/notifications' as any)}
            style={styles.notificationBell}
          >
            <Text style={styles.notificationBellText}>🔔</Text>
            {notificationUnread > 0 ? (
              <View style={styles.notificationBadge}>
                <Text style={styles.notificationBadgeText}>{notificationUnread > 99 ? '99+' : notificationUnread}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <Text style={styles.heroTitle}>
          What do you need today?
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator
          color={
            theme.colors.primary
          }
          style={
            styles.loading
          }
        />
      ) : null}

      {error ? (
        <Pressable
          onPress={() =>
            void load()
          }
          style={styles.errorCard}
        >
          <Text
            style={styles.errorTitle}
          >
            Couldn’t refresh Home
          </Text>

          <Text
            style={styles.errorText}
          >
            {error}
          </Text>

          <Text
            style={styles.retry}
          >
            Try again
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.section}>
        <CareCircleInvitationsCard />
      </View>

      <View style={styles.section}>
        <RecipientQuickPicker
          recipients={recipients}
          onSelect={openCare}
          onSomeoneElse={() =>
            openCare()
          }
          onViewAll={() =>
            router.push('/(client)/recipients' as any)
          }
        />
      </View>

      <View
        style={styles.bookWrap}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            openCare()
          }
          style={styles.bookButton}
        >
          <View>
            <Text
              style={
                styles.bookEyebrow
              }
            >
              BOOK CARE
            </Text>

            <Text
              style={styles.bookTitle}
            >
              Find the right care
            </Text>
          </View>

          <Text
            style={styles.bookArrow}
          >
            →
          </Text>
        </Pressable>
      </View>

      {active ? (
        <View style={styles.section}>
          <Text
            style={styles.sectionTitle}
          >
            Active Care
          </Text>

          <CareStatusCard
            booking={active}
            kind="active"
            onPress={() =>
              router.push(
                `/(client)/booking/${active.id}` as any,
              )
            }
          />
        </View>
      ) : null}

      {upcoming ? (
        <View style={styles.section}>
          <Text
            style={styles.sectionTitle}
          >
            Upcoming Care
          </Text>

          <CareStatusCard
            booking={upcoming}
            kind="upcoming"
            onPress={() =>
              router.push(
                `/(client)/booking/${upcoming.id}` as any,
              )
            }
          />
        </View>
      ) : null}

      <View style={styles.section}>
        <NearbyCaretakersSection
          onChooseCaretaker={(
            serviceType,
            caretaker,
          ) => {
            const draft =
              createDraft(
                serviceType,
                'NOW',
              );

            updateDraft(draft.id, {
              preferredCaretakerId:
                caretaker.caretakerId,
            });

            router.push({
              pathname:
                '/(client)/care' as any,
              params: {
                serviceType,
                draftId: draft.id,
                preferredCaretakerId:
                  caretaker.caretakerId,
              },
            });
          }}
        />
      </View>

      <View style={styles.section}>
        <CareAgainSection
          onBookAgain={bookAgain}
          onArrangeRecurring={item => {
            router.push({
              pathname:
                '/(client)/contracts/new' as any,
              params: {
                serviceType:
                  item.serviceType,

                careRecipientId:
                  item.careRecipient?.id ??
                  '',

                preferredCaretakerId:
                  item.caretaker
                    ?.isFavourite
                    ? item.caretaker.id
                    : '',
              },
            });
          }}
        />
      </View>
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
    homeHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    notificationBell: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, position: 'relative' },
    notificationBellText: { fontSize: 20 },
    notificationBadge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.danger },
    notificationBadgeText: { ...theme.typography.caption, color: theme.colors.textInverse },

    screen: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },

    content: {
      paddingBottom: 124,
    },

    hero: {
      paddingHorizontal:
        theme.spacing.lg,
      paddingTop:
        theme.spacing.lg,
      paddingBottom:
        theme.spacing.sm,
    },

    greeting: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    heroTitle: {
      ...theme.typography.pageTitle,
      color: theme.colors.text,
      marginTop:
        theme.spacing.xs,
      maxWidth: 330,
    },

    heroBody: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.sm,
      maxWidth: 340,
    },

    loading: {
      alignSelf: 'flex-start',
      marginHorizontal:
        theme.spacing.lg,
    },

    errorCard: {
      marginHorizontal:
        theme.spacing.lg,
      marginBottom:
        theme.spacing.md,
      padding:
        theme.spacing.md,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.dangerSoft,
    },

    errorTitle: {
      ...theme.typography.headline,
      color: theme.colors.danger,
    },

    errorText: {
      ...theme.typography.body,
      color: theme.colors.danger,
      marginTop:
        theme.spacing.xxs,
    },

    retry: {
      ...theme.typography.button,
      color: theme.colors.danger,
      marginTop:
        theme.spacing.sm,
    },

    section: {
      paddingHorizontal:
        theme.spacing.lg,
      marginTop:
        theme.spacing.lg,
    },

    sectionTitle: {
      ...theme.typography.sectionTitle,
      color: theme.colors.text,
      marginBottom:
        theme.spacing.sm,
    },

    bookWrap: {
      paddingHorizontal:
        theme.spacing.lg,
      marginTop:
        theme.spacing.lg,
    },

    bookButton: {
      minHeight: 76,
      paddingHorizontal:
        theme.spacing.lg,
      paddingVertical:
        theme.spacing.md,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
      ...theme.shadow.floating,
    },

    bookEyebrow: {
      ...theme.typography.label,
      color:
        theme.colors.textInverse,
      opacity: 0.8,
    },

    bookTitle: {
      ...theme.typography.sectionTitle,
      color:
        theme.colors.textInverse,
      marginTop: 3,
    },

    bookArrow: {
      ...theme.typography.titleLarge,
      color:
        theme.colors.textInverse,
    },
  }); }