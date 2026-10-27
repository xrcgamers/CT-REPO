import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  favouriteCaretaker,
  getCareAgainPrefill,
  listCareAgainSuggestions,
  removeFavouriteCaretaker,
  type CareAgainSuggestion,
} from '@/lib/care-circle-retention-api';
import {
  listCareCircleBookings,
} from '@/lib/care-circle-activity-api';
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
  bookingStatusLabel,
} from '@/features/client/booking/lifecycle';
import type {
  ClientBooking,
} from '@/lib/booking-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  getClientContract,
  listClientContracts,
} from '@/lib/contracts-api';

import type {
  ClientContractSession,
} from '@/lib/contracts-api';
import { typography as careTypography } from '@/design/typography';

type ActivityTab =
  | 'UPCOMING'
  | 'ACTIVE'
  | 'PAST';

type ActivityContractSession = {
  contractId: string;
  contractPublicCode: string;
  serviceType: string;
  recipientName: string;
  serviceLocationLabel?: string | null;
  session: ClientContractSession;
};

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
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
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

  const [
    contractSessions,
    setContractSessions,
  ] =
    useState<
      ActivityContractSession[]
    >([]);

  const [careAgain, setCareAgain] =
    useState<
      CareAgainSuggestion[]
    >([]);
  const [favouriteOverrides, setFavouriteOverrides] =
    useState<Record<string, boolean>>({});
  const [favouriteBusy, setFavouriteBusy] =
    useState<string | null>(null);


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
          contractListResponse,
        ] =
          await Promise.all([
            listCareCircleBookings(),
            listCareAgainSuggestions(),
            listClientContracts(),
          ]);

        setItems(
          bookingResponse.data ??
            [],
        );

        setCareAgain(
          retentionResponse.data ??
            [],
        );

        const contractDetails =
          await Promise.all(
            (
              contractListResponse.data ??
              []
            ).map(
              async contract => {
                try {
                  const response =
                    await getClientContract(
                      contract.id,
                    );

                  return response.data;
                } catch {
                  return null;
                }
              },
            ),
          );

        setContractSessions(
          contractDetails
            .filter(
              (
                contract,
              ): contract is NonNullable<
                typeof contract
              > =>
                Boolean(
                  contract,
                ),
            )
            .flatMap(
              contract =>
                contract.sessions.map(
                  sessionItem => ({
                    contractId:
                      contract.id,

                    contractPublicCode:
                      contract.publicCode,

                    serviceType:
                      contract.serviceType,

                    recipientName:
                      contract.recipientName,

                    serviceLocationLabel:
                      contract
                        .serviceLocation
                        ?.label ??
                      contract
                        .serviceLocation
                        ?.addressText ??
                      null,

                    session:
                      sessionItem,
                  }),
                ),
            ),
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

  const visibleContractSessions =
    useMemo(() => {
      const terminal =
        new Set([
          'CANCELLED_BY_CLIENT',
          'SERVICE_FAILURE',
          'COMPLETED',
        ]);

      const rows =
        contractSessions
          .filter(
            item =>
              !item.session.booking,
          )
          .sort(
            (a, b) => {
              const left =
                new Date(
                  a.session
                    .scheduledStartAt,
                ).getTime();

              const right =
                new Date(
                  b.session
                    .scheduledStartAt,
                ).getTime();

              return tab ===
                'PAST'
                ? right -
                    left
                : left -
                    right;
            },
          );

      if (
        tab ===
        'ACTIVE'
      ) {
        return [];
      }

      if (
        tab ===
        'PAST'
      ) {
        return rows.filter(
          item =>
            terminal.has(
              item.session
                .status,
            ),
        );
      }

      return rows.filter(
        item =>
          !terminal.has(
            item.session
              .status,
          ),
      );
    }, [
      contractSessions,
      tab,
    ]);

  async function toggleFavourite(
    suggestion: CareAgainSuggestion,
  ) {
    const caretaker = suggestion.caretaker;
    if (!caretaker || favouriteBusy === caretaker.id) return;

    const current =
      favouriteOverrides[caretaker.id] ??
      caretaker.isFavourite;

    setFavouriteBusy(caretaker.id);
    setError('');

    try {
      if (current) {
        await removeFavouriteCaretaker(caretaker.id);
      } else {
        await favouriteCaretaker(caretaker.id);
      }

      setFavouriteOverrides(previous => ({
        ...previous,
        [caretaker.id]: !current,
      }));
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          current
            ? 'We could not remove this Caretaker from favourites. Please try again.'
            : 'We could not add this Caretaker to favourites. Please try again.',
        ),
      );
    } finally {
      setFavouriteBusy(null);
    }
  }

  async function bookAgain(
    suggestion: CareAgainSuggestion,
  ) {
    const response =
      await getCareAgainPrefill(
        suggestion.bookingId,
      );

    const prefill =
      response.data;

    /*
     * Always create a NEW local booking session.
     * Historical Booking and ServiceLocation ids are never reused.
     */
    const draft =
      createDraft(
        prefill.serviceType,
        'NOW',
      );

    updateDraft(
      draft.id,
      {
        recipientName:
          suggestion.careRecipient
            ? [
                suggestion.careRecipient.firstName,
                suggestion.careRecipient.lastName,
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
      visible.length === 0 &&
      visibleContractSessions.length === 0 ? (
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
                candidate.bookingId ===
                item.id,
            );

          return (
            <Pressable
              key={item.id}
              onPress={() =>
                router.push({
                  pathname:
                    '/(client)/booking/[bookingId]' as any,
                  params: {
                    bookingId:
                      item.id,
                    from:
                      'activity',
                  },
                } as any)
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
                <View style={styles.retentionActions}>
                  {suggestion.caretaker ? (
                    <Pressable
                      disabled={
                        favouriteBusy ===
                        suggestion.caretaker.id
                      }
                      onPress={event => {
                        event.stopPropagation();
                        void toggleFavourite(
                          suggestion,
                        );
                      }}
                      style={styles.favouriteButton}
                    >
                      <Text style={styles.favouriteButtonText}>
                        {(favouriteOverrides[
                          suggestion.caretaker.id
                        ] ??
                          suggestion.caretaker
                            .isFavourite)
                          ? 'Favourited'
                          : 'Favourite Caretaker'}
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={event => {
                      event.stopPropagation();
                      void bookAgain(
                        suggestion,
                      );
                    }}
                    style={styles.bookAgain}
                  >
                    <Text style={styles.bookAgainText}>
                      Care again with{' '}
                      {suggestion.caretaker?.firstName ?? 'this Caretaker'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {visibleContractSessions.length >
      0 ? (
        <View
          style={
            styles.list
          }
        >
          <Text
            style={
              styles.eyebrow
            }
          >
            CONTRACT SCHEDULE
          </Text>

          {visibleContractSessions.map(
            item => (
              <Pressable
                key={
                  item.session.id
                }
                onPress={() =>
                  router.push({
          pathname:
            '/(client)/contracts/[contractId]/sessions/[sessionId]' as any,
          params: {

                      contractId:
                        item.contractId,

                      sessionId:
                        item.session.id,
                                from: 'activity',

          },
        } as any)
                }
                style={
                  styles.card
                }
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
                      {
                        item.recipientName
                      }
                    </Text>
                  </View>

                  <Text
                    style={
                      styles.status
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

                <Text
                  style={
                    styles.meta
                  }
                >
                  {new Intl.DateTimeFormat(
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
                    new Date(
                      item.session
                        .scheduledStartAt,
                    ),
                  )}
                  {' – '}
                  {new Intl.DateTimeFormat(
                    'en-UG',
                    {
                      timeZone:
                        'Africa/Kampala',

                      hour:
                        'numeric',

                      minute:
                        '2-digit',
                    },
                  ).format(
                    new Date(
                      item.session
                        .scheduledEndAt,
                    ),
                  )}
                </Text>

                <Text
                  style={
                    styles.location
                  }
                >
                  Contract{' '}
                  {
                    item.contractPublicCode
                  }
                  {item.serviceLocationLabel
                    ? ` · ${item.serviceLocationLabel}`
                    : ''}
                </Text>
              </Pressable>
            ),
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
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

    retentionActions: {
      marginTop: 12,
      gap: 8,
    },
    favouriteButton: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    favouriteButtonText: {
      ...careTypography.label,
      color: theme.colors.primary,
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
  }); }