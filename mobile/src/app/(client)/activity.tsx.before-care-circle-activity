import {
  router,
  useFocusEffect,
} from 'expo-router';
import {
  useCallback,
  useMemo,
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
  useAuth,
} from '@/context/auth-context';
import {
  useClientBookingDrafts,
} from '@/features/client/drafts/ClientBookingDrafts';
import {
  mobileTheme as theme,
} from '@/design';
import {
  bookingStatusLabel,
} from '@/features/client/booking/lifecycle';
import {
  getCareAgain,
  type CareAgainSuggestion,
} from '@/lib/retention-api';
import {
  listBookings,
  type ClientBooking,
} from '@/lib/booking-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

type ActivityTab =
  | 'UPCOMING'
  | 'ACTIVE'
  | 'PAST';

const ACTIVE =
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

const PAST =
  new Set([
    'COMPLETED',
    'CANCELLED',
    'EXPIRED',
  ]);

export default function ActivityScreen() {
  const {
    session,
  } = useAuth();

  const {
    createDraft,
    updateDraft,
  } = useClientBookingDrafts();

  const [tab, setTab] =
    useState<ActivityTab>(
      'UPCOMING',
    );

  const [items, setItems] =
    useState<ClientBooking[]>([]);

  const [careAgain, setCareAgain] =
    useState<
      CareAgainSuggestion[]
    >([]);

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
          bookingResponse,
          retentionResponse,
        ] =
          await Promise.all([
            listBookings(
              session.accessToken,
            ),
            getCareAgain(),
          ]);

        setItems(
          bookingResponse.data ??
            [],
        );

        setCareAgain(
          retentionResponse.data ??
            [],
        );
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not load your care activity.',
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

  const visible =
    useMemo(() => {
      const sorted = [
        ...items,
      ].sort(
        (a, b) =>
          new Date(
            b.requestedStartAt,
          ).getTime() -
          new Date(
            a.requestedStartAt,
          ).getTime(),
      );

      if (tab === 'ACTIVE') {
        return sorted.filter(
          item =>
            ACTIVE.has(
              item.status,
            ),
        );
      }

      if (tab === 'PAST') {
        return sorted.filter(
          item =>
            PAST.has(
              item.status,
            ),
        );
      }

      return sorted.filter(
        item =>
          !ACTIVE.has(
            item.status,
          ) &&
          !PAST.has(
            item.status,
          ),
      );
    }, [items, tab]);

  function bookAgain(
    suggestion:
      CareAgainSuggestion,
  ) {
    const draft =
      createDraft(
        suggestion.serviceType,
        'NOW',
      );

    updateDraft(draft.id, {
      recipientName:
        suggestion.careRecipient
          ? [
              suggestion.careRecipient
                .firstName,
              suggestion.careRecipient
                .lastName,
            ]
              .filter(Boolean)
              .join(' ')
          : '',
      careRecipientId:
        suggestion.careRecipient?.id,
      durationMinutes:
        Math.max(
          60,
          suggestion
            .requestedDurationHours *
            60,
        ),
      address:
        suggestion.location
          ?.addressText ?? '',
      latitude:
        suggestion.location
          ?.latitude ?? null,
      longitude:
        suggestion.location
          ?.longitude ?? null,
      serviceLocationId:
        undefined,
      preferredCaretakerId:
        suggestion.caretaker.id,
      activities:
        [...suggestion.activities],
      quotedBookingId:
        undefined,
      quoteSnapshot:
        undefined,
      bookingMode: 'NOW',
      scheduledAt: null,
      step: 5,
    });

    router.push({
      pathname:
        '/(client)/care' as any,
      params: {
        serviceType:
          suggestion.serviceType,
        draftId: draft.id,
      },
    });
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={
        styles.content
      }
    >
      <View style={styles.header}>
        <Text
          style={styles.eyebrow}
        >
          ACTIVITY
        </Text>

        <Text
          style={styles.title}
        >
          Your care
        </Text>

        <Text
          style={styles.subtitle}
        >
          Upcoming plans, care
          happening now, and past
          sessions in one place.
        </Text>
      </View>

      <View
        style={styles.segment}
      >
        {(
          [
            'UPCOMING',
            'ACTIVE',
            'PAST',
          ] as ActivityTab[]
        ).map(value => (
          <Pressable
            key={value}
            onPress={() =>
              setTab(value)
            }
            style={[
              styles.segmentItem,
              tab === value &&
                styles.segmentActive,
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                tab === value &&
                  styles.segmentTextActive,
              ]}
            >
              {value[0] +
                value
                  .slice(1)
                  .toLowerCase()}
            </Text>
          </Pressable>
        ))}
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
        <Text
          style={styles.error}
        >
          {error}
        </Text>
      ) : null}

      {!loading &&
      !error &&
      visible.length === 0 ? (
        <View style={styles.empty}>
          <Text
            style={styles.emptyTitle}
          >
            Nothing here yet
          </Text>

          <Text
            style={styles.emptyText}
          >
            {tab === 'PAST'
              ? 'Completed care will appear here.'
              : tab === 'ACTIVE'
                ? 'Care in progress will appear here.'
                : 'Your next confirmed care will appear here.'}
          </Text>
        </View>
      ) : null}

      <View
        style={styles.list}
      >
        {visible.map(item => {
          const suggestion =
            careAgain.find(
              candidate =>
                candidate
                  .sourceBookingId ===
                item.id,
            );

          return (
            <Pressable
              key={item.id}
              onPress={() =>
                router.push(
                  `/(client)/booking/${item.id}` as any,
                )
              }
              style={styles.card}
            >
              <View
                style={
                  styles.cardTop
                }
              >
                <View
                  style={
                    styles.cardCopy
                  }
                >
                  <Text
                    style={
                      styles.service
                    }
                  >
                    {item.serviceType
                      .replace(
                        /_/g,
                        ' ',
                      )
                      .toLowerCase()
                      .replace(
                        /^./,
                        c =>
                          c.toUpperCase(),
                      )}
                  </Text>

                  <Text
                    style={
                      styles.recipient
                    }
                  >
                    {item
                      .careRecipient
                      ?.firstName ??
                      'Care recipient'}
                  </Text>
                </View>

                <Text
                  style={
                    styles.status
                  }
                >
                  {bookingStatusLabel(
                    item.status,
                  )}
                </Text>
              </View>

              <Text
                style={styles.meta}
              >
                {new Date(
                  item.requestedStartAt,
                ).toLocaleString()}
              </Text>

              {item
                .serviceLocation
                ?.addressText ? (
                <Text
                  numberOfLines={
                    1
                  }
                  style={
                    styles.location
                  }
                >
                  {
                    item
                      .serviceLocation
                      .addressText
                  }
                </Text>
              ) : null}

              {tab === 'PAST' &&
              suggestion ? (
                <Pressable
                  onPress={event => {
                    event.stopPropagation();
                    bookAgain(
                      suggestion,
                    );
                  }}
                  style={
                    styles.bookAgain
                  }
                >
                  <Text
                    style={
                      styles.bookAgainText
                    }
                  >
                    Care again with{' '}
                    {
                      suggestion
                        .caretaker
                        .firstName
                    }
                  </Text>
                </Pressable>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles =
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },

    content: {
      paddingHorizontal:
        theme.spacing.lg,
      paddingTop:
        theme.spacing.xl,
      paddingBottom: 124,
    },

    header: {
      maxWidth: 350,
    },

    eyebrow: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.display,
      color: theme.colors.text,
      marginTop:
        theme.spacing.xs,
    },

    subtitle: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.sm,
    },

    segment: {
      flexDirection: 'row',
      marginTop:
        theme.spacing.xl,
      padding: 4,
      borderRadius:
        theme.radius.pill,
      backgroundColor:
        theme.colors
          .surfaceMuted,
    },

    segmentItem: {
      flex: 1,
      minHeight:
        theme.touch.minimum,
      borderRadius:
        theme.radius.pill,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    segmentActive: {
      backgroundColor:
        theme.colors.surface,
      ...theme.shadow.card,
    },

    segmentText: {
      ...theme.typography.label,
      color:
        theme.colors
          .textSecondary,
    },

    segmentTextActive: {
      color:
        theme.colors.primary,
    },

    loading: {
      marginTop:
        theme.spacing.xl,
    },

    error: {
      ...theme.typography.body,
      color: theme.colors.danger,
      marginTop:
        theme.spacing.lg,
    },

    empty: {
      marginTop:
        theme.spacing.xl,
      padding:
        theme.spacing.xl,
      borderRadius:
        theme.radius.xl,
      backgroundColor:
        theme.colors.surface,
    },

    emptyTitle: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    emptyText: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.xs,
    },

    list: {
      marginTop:
        theme.spacing.lg,
      gap:
        theme.spacing.sm,
    },

    card: {
      padding:
        theme.spacing.lg,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    cardTop: {
      flexDirection: 'row',
      alignItems:
        'flex-start',
      justifyContent:
        'space-between',
      gap:
        theme.spacing.md,
    },

    cardCopy: {
      flex: 1,
    },

    service: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    recipient: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop: 2,
    },

    status: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
      textAlign: 'right',
      maxWidth: 130,
    },

    meta: {
      ...theme.typography.caption,
      color:
        theme.colors
          .textSecondary,
      marginTop:
        theme.spacing.sm,
    },

    location: {
      ...theme.typography.caption,
      color:
        theme.colors
          .textTertiary,
      marginTop: 4,
    },

    bookAgain: {
      alignSelf: 'flex-start',
      marginTop:
        theme.spacing.md,
      paddingHorizontal:
        theme.spacing.md,
      minHeight:
        theme.touch.minimum,
      borderRadius:
        theme.radius.pill,
      justifyContent:
        'center',
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    bookAgainText: {
      ...theme.typography.button,
      color:
        theme.colors.primary,
    },
  });
