import {
  KeepOriginalScheduleSheet,
} from '@/features/contracts/schedule/KeepOriginalScheduleSheet';

import { typography as careTypography } from '@/design/typography';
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

import {
  router,
  useFocusEffect,
} from 'expo-router';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  CaretakeLogo,
} from '@/components/caretake-logo';

import {
  useAuth,
} from '@/context/auth-context';

import {
  acceptCaretakerOffer,
  declineCaretakerOffer,
  listCaretakerOffers,
  listCaretakerAssignments,
  type CaretakerAssignment,
  type CaretakerAssignmentOffer,
} from '@/lib/caretaker-api';

import {
  acceptContractTimeChange,
  declineContractTimeChange,
  listCaretakerContracts,
  type CaretakerContractSession,
  type CaretakerContractSummary,
} from '@/lib/caretaker-contracts-api';

import {
  mobileTheme as theme,
} from '@/design';

import {
  getUserErrorMessage,
} from '@/lib/user-error';



type PendingTimeChange = {
  contract:
    CaretakerContractSummary;

  session:
    CaretakerContractSession;
};

export default function CareTakerHome() {
  const { session } = useAuth();

  const firstName =
    session?.user.firstName?.trim();

  const [offers, setOffers] = useState<
    CaretakerAssignmentOffer[]
  >([]);

  const [assignments, setAssignments] =
    useState<CaretakerAssignment[]>([]);

  const [contracts, setContracts] =
  useState<CaretakerContractSummary[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [
    declineTimeChangeTarget,
    setDeclineTimeChangeTarget,
  ] =
    useState<
      PendingTimeChange | null
    >(null);

  const [error, setError] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState<string | null>(null);

  const [busyAttemptId, setBusyAttemptId] =
    useState<string | null>(null);

  const [, setClock] =
    useState(Date.now());

  /*
   * Keep offer countdowns moving while
   * this screen is mounted.
   */
  useEffect(() => {
    const timer = setInterval(() => {
      setClock(Date.now());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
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

        const [
  offerResponse,
  assignmentResponse,
  contractResponse,
] = await Promise.all([
  listCaretakerOffers(
    session.accessToken,
  ),

  listCaretakerAssignments(
    session.accessToken,
  ),

  listCaretakerContracts(),
]);

        /*
         * Backend remains authoritative for
         * expiry. This prevents an offer that
         * expired between response and render
         * from flashing on screen.
         */
        const now = Date.now();

        setOffers(
          offerResponse.data.filter(
            (offer) =>
              new Date(
                offer.expiresAt,
              ).getTime() > now,
          ),
        );

        setAssignments(
          assignmentResponse.data,
        );
        setContracts(
  contractResponse,
);
      } catch (e: unknown) {
        setError(
          getUserErrorMessage(
            e,
            'We could not load your care requests.',
          ),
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
       * Poll only while CareTake is focused.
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

      const response =
        await acceptCaretakerOffer(
          session.accessToken,
          offer.id,
        );

      setOffers((current) =>
        current.filter(
          (item) => item.id !== offer.id,
        ),
      );

      const sessionId =
        response.data?.session?.id;

      if (sessionId) {
        router.replace({
          pathname:
            '/(caretaker)/active',
          params: {
            sessionId,
          },
        });

        return;
      }

      setMessage(
        'Care request accepted. Open Active Care to continue.',
      );

      await loadOffers(false);
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not accept this care request. Please refresh your requests and try again.',
        ),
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
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'This care request could not be declined.',
        ),
      );

      await loadOffers(false);
    } finally {
      setBusyAttemptId(null);
    }
  }

  const activeAssignments =
    assignments.filter(
      (item) => item.status === 'ACTIVE',
    );

  const pendingContracts =
    contracts.filter(
      (contract) =>
        contract.bucket === 'NEEDS_RESPONSE',
    );

  const pendingContractCount =
    pendingContracts.length;

  const pendingTimeChanges:
    PendingTimeChange[] =
    contracts.flatMap(
      contract =>
        contract.sessions
          .filter(
            item =>
              item.status ===
                'TIME_CHANGE_REQUESTED' &&
              Boolean(
                item.proposedStartAt,
              ),
          )
          .map(
            item => ({
              contract,
              session:
                item,
            }),
          ),
    );

  function removeResolvedTimeChange(
    contractId: string,
    sessionId: string,
  ) {
    setContracts(
      current =>
        current.map(
          contract =>
            contract.id ===
            contractId
              ? {
                  ...contract,

                  sessions:
                    contract.sessions.map(
                      session =>
                        session.id ===
                        sessionId
                          ? {
                              ...session,

                              status:
                                'CONFIRMED',

                              proposedStartAt:
                                null,

                              proposedEndAt:
                                null,

                              requestedStartAt:
                                null,
                            }
                          : session,
                    ),
                }
              : contract,
        ),
    );
  }

  async function acceptTimeChangeRequest(
    item:
      PendingTimeChange,
  ) {
    if (busyAttemptId) {
      return;
    }

    const busyId =
      `time:${item.session.id}`;

    try {
      setBusyAttemptId(
        busyId,
      );

      setError(
        null,
      );

      setMessage(
        null,
      );

      await acceptContractTimeChange(
        item.contract.id,
        item.session.id,
      );

      removeResolvedTimeChange(
        item.contract.id,
        item.session.id,
      );

      setMessage(
        'Schedule change accepted.',
      );

      await loadOffers(
        false,
      );
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not accept this schedule change.',
        ),
      );

      await loadOffers(
        false,
      );
    } finally {
      setBusyAttemptId(
        null,
      );
    }
  }

  function declineTimeChangeRequest(
    item:
      PendingTimeChange,
  ) {
    if (busyAttemptId) {
      return;
    }

    setDeclineTimeChangeTarget(
      item,
    );
  }

  async function submitTimeChangeDecline(
    reason: string,
  ) {
    const item =
      declineTimeChangeTarget;

    if (
      !item ||
      busyAttemptId
    ) {
      return;
    }

    const busyId =
      `time:${item.session.id}`;

    try {
      setBusyAttemptId(
        busyId,
      );

      setError(
        null,
      );

      setMessage(
        null,
      );

      await declineContractTimeChange(
        item.contract.id,
        item.session.id,
        reason,
      );

      removeResolvedTimeChange(
        item.contract.id,
        item.session.id,
      );

      setDeclineTimeChangeTarget(
        null,
      );

      setMessage(
        'Original schedule kept. Your reason was sent to the client.',
      );

      await loadOffers(
        false,
      );
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not send your schedule response.',
        ),
      );
    } finally {
      setBusyAttemptId(
        null,
      );
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.greeting}>Care</Text>
            <Text style={styles.subhead}>
              {firstName
                ? `${firstName}, respond to requests and continue active care.`
                : 'Respond to requests and continue active care.'}
            </Text>
          </View>
          <CaretakeLogo size={52} />
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.loadingText}>Checking care…</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void loadOffers(true)}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}

        {pendingTimeChanges.length > 0 ? (
          <>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionEyebrow}>
                  SCHEDULE CHANGES
                </Text>

                <Text style={styles.sectionTitle}>
                  {pendingTimeChanges.length === 1
                    ? '1 request needs your response'
                    : `${pendingTimeChanges.length} requests need your response`}
                </Text>
              </View>

              <View style={styles.countPill}>
                <Text style={styles.countText}>
                  {pendingTimeChanges.length}
                </Text>
              </View>
            </View>

            {pendingTimeChanges.map(
              item => {
                const busyId =
                  `time:${item.session.id}`;

                const isBusy =
                  busyAttemptId ===
                  busyId;

                return (
                  <TimeChangeCard
                    key={
                      item.session.id
                    }
                    item={
                      item
                    }
                    busy={
                      isBusy
                    }
                    disabled={
                      Boolean(
                        busyAttemptId,
                      )
                    }
                    onAccept={() =>
                      void acceptTimeChangeRequest(
                        item,
                      )
                    }
                    onDecline={() =>
                      void declineTimeChangeRequest(
                        item,
                      )
                    }
                    onOpen={() =>
                      router.push({
                        pathname:
                          '/(caretaker)/care-contracts/[contractId]/sessions/[sessionId]',

                        params: {
                          contractId:
                            item.contract.id,

                          sessionId:
                            item.session.id,
                        },
                      } as any)
                    }
                  />
                );
              },
            )}
          </>
        ) : null}

        {activeAssignments.length > 0 ? (
          <View style={styles.todayCard}>
            <View style={styles.todayIcon}>
              <Text style={styles.todayIconText}>C</Text>
            </View>
            <View style={styles.todayCopy}>
              <Text style={styles.todayTitle}>Care in progress</Text>
              <Text style={styles.todayBody}>Continue the current care workflow.</Text>
            </View>
            <Pressable
              onPress={() => {
                const assignment = activeAssignments[0];
                const sessionId = assignment.booking.session?.id;
                if (sessionId) {
                  router.push({
                    pathname: '/(caretaker)/active',
                    params: { sessionId },
                  });
                  return;
                }
                router.push('/(caretaker)/schedule');
              }}
            >
              <Text style={styles.openCareText}>Continue care</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionEyebrow}>CARE REQUESTS</Text>
            <Text style={styles.sectionTitle}>New requests</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countText}>{offers.length}</Text>
          </View>
        </View>

        {!loading && offers.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Text style={styles.emptyIconText}>✓</Text>
            </View>
            <Text style={styles.emptyTitle}>No care needs your attention right now</Text>
            <Text style={styles.emptyBody}>
              New care requests and schedule changes that need your response will appear here.
            </Text>
          </View>
        ) : null}

        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            offer={offer}
            busy={busyAttemptId === offer.id}
            disabled={Boolean(busyAttemptId)}
            onAccept={() => void accept(offer)}
            onDecline={() => void decline(offer)}
          />
        ))}

        {pendingContractCount > 0 ? (
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionEyebrow}>CARE CONTRACTS</Text>
              <Text style={styles.sectionTitle}>
                {pendingContractCount === 1
                  ? '1 contract needs your response'
                  : `${pendingContractCount} contracts need your response`}
              </Text>
            </View>
            <Pressable
              style={styles.scheduleButton}
              onPress={() => router.push('/(caretaker)/care-contracts')}
            >
              <Text style={styles.scheduleButtonText}>Review</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <KeepOriginalScheduleSheet
        visible={
          Boolean(
            declineTimeChangeTarget,
          )
        }
        busy={
          Boolean(
            busyAttemptId,
          )
        }
        onClose={() =>
          setDeclineTimeChangeTarget(
            null,
          )
        }
        onSubmit={reason =>
          void submitTimeChangeDecline(
            reason,
          )
        }
      />
    </SafeAreaView>
  );
}

function TimeChangeCard({
  item,
  busy,
  disabled,
  onAccept,
  onDecline,
  onOpen,
}: {
  item:
    PendingTimeChange;

  busy:
    boolean;

  disabled:
    boolean;

  onAccept:
    () => void;

  onDecline:
    () => void;

  onOpen:
    () => void;
}) {
  const {
    contract,
    session,
  } = item;

  return (
    <View
      style={
        styles.timeChangeCard
      }
    >
      <Pressable
        onPress={
          onOpen
        }
        style={
          styles.timeChangeOpen
        }
      >
        <View
          style={
            styles.timeChangeTop
          }
        >
          <View
            style={
              styles.timeChangeBadge
            }
          >
            <Text
              style={
                styles.timeChangeBadgeText
              }
            >
              ACTION REQUIRED
            </Text>
          </View>

          <Text
            style={
              styles.timeChangeCode
            }
          >
            {
              contract.publicCode
            }
          </Text>
        </View>

        <Text
          style={
            styles.timeChangeTitle
          }
        >
          {serviceLabel(
            contract.serviceType,
          )}
          {' · '}
          {
            contract.recipientName
          }
        </Text>

        <View
          style={
            styles.timeChangeCompare
          }
        >
          <View
            style={
              styles.timeChangeBlock
            }
          >
            <Text
              style={
                styles.timeChangeLabel
              }
            >
              Current
            </Text>

            <Text
              style={
                styles.timeChangeValue
              }
            >
              {formatDateTime(
                session.scheduledStartAt,
              )}
            </Text>

            <Text
              style={
                styles.timeChangeEnd
              }
            >
              Until{' '}
              {formatDateTime(
                session.scheduledEndAt,
              )}
            </Text>
          </View>

          <View
            style={
              styles.timeChangeArrowWrap
            }
          >
            <Text
              style={
                styles.timeChangeArrow
              }
            >
              →
            </Text>
          </View>

          <View
            style={
              styles.timeChangeBlock
            }
          >
            <Text
              style={
                styles.timeChangeLabel
              }
            >
              Requested
            </Text>

            <Text
              style={
                styles.timeChangeValueRequested
              }
            >
              {formatDateTime(
                session.proposedStartAt!,
              )}
            </Text>

            {session.proposedEndAt ? (
              <Text
                style={
                  styles.timeChangeEnd
                }
              >
                Until{' '}
                {formatDateTime(
                  session.proposedEndAt,
                )}
              </Text>
            ) : null}
          </View>
        </View>

        <Text
          style={
            styles.timeChangeDetailsLink
          }
        >
          View session details
        </Text>
      </Pressable>

      <View
        style={
          styles.timeChangeActions
        }
      >
        <Pressable
          disabled={
            busy ||
            disabled
          }
          onPress={
            onDecline
          }
          style={[
            styles.timeChangeSecondary,

            (
              busy ||
              disabled
            ) &&
              styles.disabled,
          ]}
        >
          <Text
            style={
              styles.timeChangeSecondaryText
            }
          >
            Keep original
          </Text>
        </Pressable>

        <Pressable
          disabled={
            busy ||
            disabled
          }
          onPress={
            onAccept
          }
          style={[
            styles.timeChangePrimary,

            (
              busy ||
              disabled
            ) &&
              styles.disabled,
          ]}
        >
          {busy ? (
            <ActivityIndicator
              color="#FFFFFF"
            />
          ) : (
            <Text
              style={
                styles.timeChangePrimaryText
              }
            >
              Accept change
            </Text>
          )}
        </Pressable>
      </View>
    </View>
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
    getRemainingTime(
      offer.expiresAt,
    );

  const location =
    offer.booking.serviceLocation;

  const locationPrimary =
    location?.label?.trim() ||
    location?.addressText?.trim() ||
    'Care location will be shown after you accept the request.';

  const locationSecondary =
    location?.label?.trim() &&
    location?.addressText?.trim()
      ? location.addressText.trim()
      : null;

  const durationHours =
    offer.booking
      .requestedDurationMinutes / 60;

  return (
    <View style={styles.offerCard}>
      <View
        style={styles.offerTop}
      >
        <View
          style={styles.offerBadge}
        >
          <Text
            style={
              styles.offerBadgeText
            }
          >
            NEW REQUEST
          </Text>
        </View>

        <Text
          style={styles.timer}
        >
          {remaining}
        </Text>
      </View>

      <Text
        style={styles.serviceTitle}
      >
        {serviceLabel(
          offer.booking.serviceType,
        )}
      </Text>

      <Text
        style={styles.bookingCode}
      >
        {offer.booking.publicCode}
      </Text>

      <View
        style={styles.detailRow}
      >
        <Text
          style={styles.detailLabel}
        >
          When
        </Text>

        <Text
          style={styles.detailValue}
        >
          {formatDateTime(
            offer.booking
              .requestedStartAt,
          )}
        </Text>
      </View>

      <View
        style={styles.detailRow}
      >
        <Text
          style={styles.detailLabel}
        >
          Duration
        </Text>

        <Text
          style={styles.detailValue}
        >
          {formatDuration(
            durationHours,
          )}
        </Text>
      </View>

      {typeof offer.distanceMeters ===
      'number' ? (
        <View
          style={styles.detailRow}
        >
          <Text
            style={
              styles.detailLabel
            }
          >
            Distance
          </Text>

          <Text
            style={
              styles.detailValue
            }
          >
            {formatDistance(
              offer.distanceMeters,
            )}
          </Text>
        </View>
      ) : null}

      <View
        style={styles.detailRow}
      >
        <Text
          style={styles.detailLabel}
        >
          Location
        </Text>

        <View
          style={
            styles.detailValueWrap
          }
        >
          <Text
            style={
              styles.detailValue
            }
          >
            {locationPrimary}
          </Text>

          {locationSecondary ? (
            <Text
              style={
                styles.addressText
              }
            >
              {locationSecondary}
            </Text>
          ) : null}
        </View>
      </View>

      {(offer.booking.activities
        ?.length ?? 0) > 0 ? (
        <View
          style={styles.activities}
        >
          <Text
            style={
              styles.activitiesTitle
            }
          >
            What you&apos;ll help with
          </Text>

          {(offer.booking.activities ??
            [])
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

      <View
        style={styles.actions}
      >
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
          <Text
            style={
              styles.declineText
            }
          >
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
              color={
                theme.colors
                  .background
              }
            />
          ) : (
            <Text
              style={
                styles.acceptText
              }
            >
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

function formatDistance(
  distanceMeters: number,
) {
  if (distanceMeters < 1000) {
    return `${Math.round(
      distanceMeters,
    )} m away`;
  }

  return `${(
    distanceMeters / 1000
  ).toFixed(1)} km away`;
}

function formatDateTime(
  value: string,
) {
  const date = new Date(value);

  if (
    Number.isNaN(date.getTime())
  ) {
    return value;
  }

  /*
   * Execution timestamps are UTC
   * instants from the backend but are
   * displayed in Uganda local time.
   */
  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    },
  ).format(date);
}

function formatDuration(
  hours: number,
) {
  if (Number.isInteger(hours)) {
    return `${hours} ${
      hours === 1
        ? 'hour'
        : 'hours'
    }`;
  }

  const wholeHours =
    Math.floor(hours);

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

  const totalSeconds =
    Math.ceil(
      remainingMs / 1000,
    );

  const minutes =
    Math.floor(
      totalSeconds / 60,
    );

  const seconds =
    totalSeconds % 60;

  if (minutes >= 60) {
    const hours =
      Math.floor(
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

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },

    content: {
      paddingHorizontal: 18,
      paddingBottom: 120,
    },

    header: {
      paddingTop: 8,
      paddingBottom: 22,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
    },

    headerCopy: {
      flex: 1,
      paddingRight: 14,
    },

    greeting: {
    ...careTypography.body,
      color: theme.colors.text,
    },

    subhead: {
    ...careTypography.body,
      marginTop: 4,
      color:
        theme.colors
          .textSecondary,
    },

    sectionHeader: {
      marginTop: 8,
      marginBottom: 12,
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
    },

    sectionEyebrow: {
    ...careTypography.label,
      color:
        theme.colors
          .primaryLight,
    },

    sectionTitle: {
    ...careTypography.headline,
      marginTop: 4,
      color: theme.colors.text,
    },

    countPill: {
      minWidth: 30,
      height: 30,
      paddingHorizontal: 9,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    countText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    scheduleButton: {
      minHeight: 36,
      paddingHorizontal: 13,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    scheduleButtonText: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    /*
     * Contracts lives inside CareTake.
     * It is intentionally not a fourth
     * bottom-navigation destination.
     */
    contractCard: {
      minHeight: 92,
      marginBottom: 12,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    contractCardAttention: {
  borderColor:
    theme.colors.primary,
  backgroundColor:
    theme.colors.surface,
},

    contractIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    contractIconText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    contractCopy: {
      flex: 1,
      marginLeft: 14,
      paddingRight: 10,
    },

    contractTitleRow: {
  flexDirection: 'row',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 8,
},

contractResponseBadge: {
  paddingHorizontal: 8,
  paddingVertical: 4,
  borderRadius: 999,
  backgroundColor:
    theme.colors.primarySoft,
  borderWidth: 1,
  borderColor:
    theme.colors.primary,
},

contractResponseBadgeText: {
    ...careTypography.label,
  color:
    theme.colors.primary,
},

    contractTitle: {
    ...careTypography.headline,
      color: theme.colors.text,
    },

    contractBody: {
    ...careTypography.body,
      marginTop: 4,
      color:
        theme.colors
          .textSecondary,
    },

    contractAction: {
    ...careTypography.button,
  marginTop: 7,
  color:
    theme.colors.primary,
},

    contractArrow: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    upcomingCard: {
      marginBottom: 12,
      padding: 17,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    upcomingTop: {
      flexDirection: 'row',
      justifyContent:
        'space-between',
      alignItems: 'center',
      gap: 10,
    },

    upcomingServicePill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor:
        theme.colors.primarySoft,
    },

    upcomingServiceText: {
    ...careTypography.headline,
      color:
        theme.colors.primary,
    },

    upcomingCode: {
    ...careTypography.label,
      color:
        theme.colors
          .textTertiary,
    },

    upcomingWhen: {
    ...careTypography.body,
      marginTop: 12,
      color: theme.colors.text,
    },

    upcomingLocationBlock: {
      marginTop: 10,
      gap: 3,
    },

    upcomingLocationLabel: {
    ...careTypography.label,
      color:
        theme.colors
          .textTertiary,
    },

    upcomingLocation: {
    ...careTypography.body,
      marginTop: 2,
      color:
        theme.colors
          .textSecondary,
    },

    openCareText: {
    ...careTypography.body,
      marginTop: 12,
      color:
        theme.colors.primary,
    },

    loadingBox: {
      paddingVertical: 28,
      alignItems: 'center',
    },

    loadingText: {
    ...careTypography.body,
      marginTop: 9,
      color:
        theme.colors
          .textSecondary,
    },

    errorBox: {
      marginBottom: 12,
      padding: 15,
      borderRadius: 16,
      backgroundColor:
        'rgba(217,85,104,0.08)',
      borderWidth: 1,
      borderColor:
        'rgba(217,85,104,0.30)',
    },

    errorText: {
    ...careTypography.body,
      color:
        theme.colors.danger,
    },

    retry: {
    ...careTypography.button,
      marginTop: 9,
      color:
        theme.colors.primary,
    },

    successBox: {
      marginBottom: 12,
      padding: 15,
      borderRadius: 16,
      backgroundColor:
        'rgba(46,156,98,0.08)',
      borderWidth: 1,
      borderColor:
        'rgba(46,156,98,0.30)',
    },

    successText: {
    ...careTypography.body,
      color:
        theme.colors.success,
    },

    emptyCard: {
      minHeight: 165,
      padding: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 22,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    emptyIcon: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    emptyIconText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    emptyTitle: {
    ...careTypography.headline,
      marginTop: 12,
      color: theme.colors.text,
    },

    emptyBody: {
    ...careTypography.body,
      marginTop: 6,
      maxWidth: 280,
      color:
        theme.colors
          .textSecondary,
      textAlign: 'center',
    },

    timeChangeCard: {
      marginBottom:
        14,

      borderRadius:
        22,

      overflow:
        'hidden',

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.surface,
    },

    timeChangeOpen: {
      padding:
        18,
    },

    timeChangeTop: {
      flexDirection:
        'row',

      alignItems:
        'center',

      justifyContent:
        'space-between',

      gap:
        10,
    },

    timeChangeBadge: {
      paddingHorizontal:
        9,

      paddingVertical:
        5,

      borderRadius:
        999,

      backgroundColor:
        theme.colors.primarySoft,
    },

    timeChangeBadgeText: {
      ...careTypography.label,

      color:
        theme.colors.primary,
    },

    timeChangeCode: {
      ...careTypography.caption,

      color:
        theme.colors.textTertiary,
    },

    timeChangeTitle: {
      ...careTypography.headline,

      marginTop:
        14,

      color:
        theme.colors.text,
    },

    timeChangeCompare: {
      flexDirection:
        'row',

      alignItems:
        'stretch',

      gap:
        8,

      marginTop:
        16,
    },

    timeChangeBlock: {
      flex:
        1,

      padding:
        12,

      borderRadius:
        14,

      backgroundColor:
        theme.colors.background,
    },

    timeChangeLabel: {
      ...careTypography.label,

      color:
        theme.colors.textTertiary,
    },

    timeChangeValue: {
      ...careTypography.body,

      marginTop:
        5,

      color:
        theme.colors.text,
    },

    timeChangeValueRequested: {
      ...careTypography.body,

      marginTop:
        5,

      color:
        theme.colors.primary,
    },

    timeChangeEnd: {
      ...careTypography.caption,

      marginTop:
        3,

      color:
        theme.colors.textSecondary,
    },

    timeChangeArrowWrap: {
      alignItems:
        'center',

      justifyContent:
        'center',
    },

    timeChangeArrow: {
      ...careTypography.headline,

      color:
        theme.colors.primary,
    },

    timeChangeDetailsLink: {
      ...careTypography.button,

      marginTop:
        14,

      color:
        theme.colors.primary,
    },

    timeChangeActions: {
      flexDirection:
        'row',

      gap:
        10,

      paddingHorizontal:
        18,

      paddingBottom:
        18,
    },

    timeChangeSecondary: {
      flex:
        1,

      minHeight:
        50,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        14,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    timeChangeSecondaryText: {
      ...careTypography.button,

      color:
        theme.colors.textSecondary,
    },

    timeChangePrimary: {
      flex:
        1.25,

      minHeight:
        50,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        14,

      backgroundColor:
        theme.colors.primary,
    },

    timeChangePrimaryText: {
      ...careTypography.button,

      color:
        '#FFFFFF',
    },

    offerCard: {
      marginBottom: 14,
      padding: 18,
      borderRadius: 22,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.primary,
    },

    offerTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
    },

    offerBadge: {
      paddingVertical: 5,
      paddingHorizontal: 9,
      borderRadius: 999,
      backgroundColor:
        theme.colors.primarySoft,
    },

    offerBadgeText: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    timer: {
    ...careTypography.caption,
      color:
        theme.colors.warning,
    },

    serviceTitle: {
    ...careTypography.headline,
      marginTop: 15,
      color: theme.colors.text,
    },

    bookingCode: {
    ...careTypography.label,
      marginTop: 4,
      marginBottom: 16,
      color:
        theme.colors
          .textSecondary,
    },

    detailRow: {
      paddingVertical: 9,
      flexDirection: 'row',
      alignItems: 'flex-start',
      borderTopWidth:
        StyleSheet.hairlineWidth,
      borderTopColor:
        theme.colors.divider,
    },

    detailLabel: {
    ...careTypography.label,
      width: 75,
      color:
        theme.colors
          .textSecondary,
    },

    detailValueWrap: {
      flex: 1,
    },

    detailValue: {
    ...careTypography.body,
      flex: 1,
      color:
        theme.colors
          .textSecondary,
    },

    addressText: {
    ...careTypography.body,
      marginTop: 3,
      color:
        theme.colors
          .textSecondary,
    },

    activities: {
      marginTop: 14,
      padding: 14,
      borderRadius: 15,
      backgroundColor:
        theme.colors.background,
    },

    activitiesTitle: {
    ...careTypography.headline,
      color: theme.colors.text,
    },

    activity: {
    ...careTypography.body,
      marginTop: 7,
      color:
        theme.colors
          .textSecondary,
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
      borderColor:
        theme.colors.border,
    },

    declineText: {
    ...careTypography.body,
      color:
        theme.colors
          .textSecondary,
    },

    acceptButton: {
      flex: 1.4,
      minHeight: 50,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primary,
    },

    acceptText: {
    ...careTypography.body,
      color: '#FFFFFF',
    },

    disabled: {
      opacity: 0.5,
    },

    pressed: {
      opacity: 0.82,
      transform: [
        {
          scale: 0.99,
        },
      ],
    },

    todayCard: {
      minHeight: 98,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 16,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    todayIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    todayIconText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    todayCopy: {
      flex: 1,
      marginLeft: 14,
    },

    todayTitle: {
    ...careTypography.headline,
      color: theme.colors.text,
    },

    todayBody: {
    ...careTypography.body,
      marginTop: 5,
      color:
        theme.colors
          .textSecondary,
    },
  });