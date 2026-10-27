// CARETAKE_PAYMENT_UX_REDESIGN_V1
// CARETAKE_CLIENT_CONTRACT_UPFRONT_PAYMENT_UI_V1
// CARETAKE_CLIENT_CONTRACT_LIVE_STATE_V1
import { typography as careTypography } from '@/design/typography';
import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import type {
  ReactNode,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { InlineFieldError } from '@/components/form/InlineFieldError';
import {
  CareTakePaymentSheet,
} from '@/components/finance/CareTakePaymentSheet';
import {
  CareTakeScheduleOverview,
} from '@/components/date/CareTakeScheduleOverview';

import {
  acknowledgeContractAmendment,
  cancelClientContract,
  cancelClientContractSession,
  getClientContract,
  requestClientContractTimeChange,
} from '@/lib/contracts-api';

import type {
  ClientContractDetail,
  ClientContractSession,
} from '@/lib/contracts-api';

import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  initiateContractUpfrontPayment,
} from '@/lib/finance-api';
import { contractPresentation, contractSessionPresentation } from '@/lib/contract-status';

const DAY_LABEL: Record<
  string,
  string
> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

type SessionAction =
  | 'CANCEL'
  | 'TIME_CHANGE'
  | null;

function statusLabel(status: string) {
  const contract = contractPresentation(status);
  if (contract.title !== 'Contract update') return contract.title;
  return contractSessionPresentation(status).title;
}

function money(
  amount?: number,
  currency = 'UGX',
) {
  if (
    typeof amount !==
    'number'
  ) {
    return 'Not available';
  }

  return `${currency} ${Math.round(
    amount,
  ).toLocaleString(
    'en-UG',
  )}`;
}

function formatDate(
  value: string,
) {
  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',

      day: 'numeric',
      month: 'short',
      year: 'numeric',
    },
  ).format(date);
}

function formatDateTime(
  value: string,
) {
  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',

      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    },
  ).format(date);
}

function formatTime(
  value: string,
) {
  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',

      hour: 'numeric',
      minute: '2-digit',
    },
  ).format(date);
}

function durationLabel(
  minutes: number,
) {
  const hours =
    Math.floor(
      minutes / 60,
    );

  const remaining =
    minutes % 60;

  if (
    hours > 0 &&
    remaining > 0
  ) {
    return `${hours}h ${remaining}m`;
  }

  if (hours > 0) {
    return `${hours} ${
      hours === 1
        ? 'hour'
        : 'hours'
    }`;
  }

  return `${remaining} min`;
}

function isTerminalSession(
  status: string,
) {
  return [
    'CANCELLED_BY_CLIENT',
    'SERVICE_FAILURE',
    'COMPLETED',
  ].includes(status);
}

export default function ClientContractDetailScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const params =
    useLocalSearchParams<{
      contractId?:
        | string
        | string[];
      from?: string | string[];
      sessionId?: string | string[];
      sessionFrom?: string | string[];
    }>();

  const contractId =
    useMemo(() => {
      const value =
        Array.isArray(
          params.contractId,
        )
          ? params
              .contractId[0]
          : params.contractId;

      return (
        value?.trim() ??
        ''
      );
    }, [
      params.contractId,
    ]);

  const validId =
    !!contractId &&
    ![
      'index',
      'undefined',
      'null',
    ].includes(
      contractId.toLowerCase(),
    );


  const navigationFrom =
    useMemo(() => {
      const raw =
        Array.isArray(params.from)
          ? params.from[0]
          : params.from;

      return raw ?? '';
    }, [params.from]);

  const returnSessionId =
    useMemo(() => {
      const raw =
        Array.isArray(params.sessionId)
          ? params.sessionId[0]
          : params.sessionId;

      return raw ?? '';
    }, [params.sessionId]);

  const returnSessionFrom =
    useMemo(() => {
      const raw =
        Array.isArray(params.sessionFrom)
          ? params.sessionFrom[0]
          : params.sessionFrom;

      return raw ?? 'activity';
    }, [params.sessionFrom]);

  function goBackFromContract() {
    if (
      navigationFrom === 'session' &&
      returnSessionId
    ) {
      router.replace({
        pathname:
          '/(client)/contracts/[contractId]/sessions/[sessionId]' as any,
        params: {
          contractId,
          sessionId:
            returnSessionId,
          from:
            returnSessionFrom ===
            'contract'
              ? 'contract'
              : 'activity',
        },
      } as any);

      return;
    }

    router.replace(
      '/(client)/contracts' as any,
    );
  }

  const [
    contract,
    setContract,
  ] =
    useState<
      ClientContractDetail | null
    >(null);

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    refreshing,
    setRefreshing,
  ] =
    useState(false);

  const [
    error,
    setError,
  ] =
    useState('');

  const [
    showCancel,
    setShowCancel,
  ] =
    useState(false);

  const [
    cancelReason,
    setCancelReason,
  ] =
    useState('');

  const [
    cancelling,
    setCancelling,
  ] =
    useState(false);

  const [
    cancelTouched,
    setCancelTouched,
  ] =
    useState(false);

  const cancelReasonError =
    cancelReason
      .trim()
      .length >=
    3
      ? ''
      : 'Enter at least 3 characters explaining why you need to cancel.';

  const [
    sessionAction,
    setSessionAction,
  ] =
    useState<SessionAction>(
      null,
    );

  const [
    selectedSession,
    setSelectedSession,
  ] =
    useState<
      ClientContractSession | null
    >(null);

  const [
    sessionReason,
    setSessionReason,
  ] =
    useState('');

  const [
    requestedStartAt,
    setRequestedStartAt,
  ] =
    useState('');

  const [
    sessionBusy,
    setSessionBusy,
  ] =
    useState(false);

  const [
    amendmentBusy,
    setAmendmentBusy,
  ] =
    useState('');

  const [
    paymentBusy,
    setPaymentBusy,
  ] =
    useState(false);

  const [
    showPaymentSheet,
    setShowPaymentSheet,
  ] =
    useState(false);

  const [
    showPaymentSuccess,
    setShowPaymentSuccess,
  ] =
    useState(false);

  const [
    paymentFlowStarted,
    setPaymentFlowStarted,
  ] =
    useState(false);

  const load =
    useCallback(
      async (
        refresh = false,
      ) => {
        if (!validId) {
          setError(
            'This contract link is invalid.',
          );

          setLoading(
            false,
          );

          return;
        }

        if (refresh) {
          setRefreshing(
            true,
          );
        } else {
          setLoading(
            true,
          );
        }

        setError('');

        try {
          const response =
            await getClientContract(
              contractId,
            );

          setContract(
            response.data,
          );
        } catch (
          err: unknown
        ) {
          setError(
            getUserErrorMessage(
              err,
              'We could not load this care contract.',
            ),
          );
        } finally {
          setLoading(
            false,
          );

          setRefreshing(
            false,
          );
        }
      },
      [
        contractId,
        validId,
      ],
    );

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void load();

      /*
       * CARETAKE_CLIENT_CONTRACT_LIVE_STATE_V1
       *
       * Contract lifecycle changes are server-driven:
       * staff approval -> caretaker matching/confirmation -> active.
       * While this screen is focused, silently re-read authoritative
       * state so the Client does not remain stuck on an old phase.
       */
      const timer =
        setInterval(() => {
          if (!validId) {
            return;
          }

          void getClientContract(
            contractId,
          )
            .then(response => {
              if (!active) {
                return;
              }

              setContract(
                response.data,
              );
            })
            .catch(() => {
              /*
               * Silent polling must not replace the last good screen
               * state with a transient network error. Pull-to-refresh
               * remains available for explicit retry/error feedback.
               */
            });
        }, 5000);

      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [
      contractId,
      load,
      validId,
    ]),
  );

  /*
   * CARETAKE_CLIENT_CONTRACT_UPFRONT_PAYMENT_UI_V1
   *
   * Contract funding happens before primary caretaker matching.
   * The backend owns the amount and returns a provider-hosted checkout.
   * The app never marks the contract paid itself; existing focus/poll
   * refreshes observe the server transition after webhook verification.
   */
  async function payContract() {
    if (
      !contract ||
      contract.status !==
        'PENDING_CLIENT_PAYMENT' ||
      paymentBusy
    ) {
      return;
    }

    setPaymentBusy(
      true,
    );

    setError('');

    try {
      const response =
        await initiateContractUpfrontPayment(
          contract.id,
        );

      if (
        response.data.status ===
          'SUCCESSFUL'
      ) {
        setShowPaymentSheet(
          false,
        );

        setShowPaymentSuccess(
          true,
        );

        await load();

        return;
      }

      const checkoutUrl =
        response.data
          .checkoutUrl;

      if (!checkoutUrl) {
        throw new Error(
          'The secure payment checkout is not available yet. Please try again.',
        );
      }

      const supported =
        await Linking.canOpenURL(
          checkoutUrl,
        );

      if (!supported) {
        throw new Error(
          'This secure payment link cannot be opened on this device.',
        );
      }

      setPaymentFlowStarted(
        true,
      );

      setShowPaymentSheet(
        false,
      );

      await Linking.openURL(
        checkoutUrl,
      );
    } catch (
      err: unknown
    ) {
      setError(
        getUserErrorMessage(
          err,
          'We could not start the contract payment.',
        ),
      );
    } finally {
      setPaymentBusy(
        false,
      );
    }
  }

  async function cancelContract() {
    if (!contract) {
      return;
    }

    const reason =
      cancelReason.trim();

    setCancelTouched(
      true,
    );

    if (
      cancelReasonError
    ) {
      return;
    }

    setCancelling(
      true,
    );

    setError('');

    try {
      await cancelClientContract(
        contract.id,
        reason,
      );

      setShowCancel(
        false,
      );

      setCancelReason(
        '',
      );

      await load();

      router.replace(
        '/(client)/contracts' as any,
      );
    } catch (
      err: unknown
    ) {
      setError(
        getUserErrorMessage(
          err,
          'We could not cancel this contract.',
        ),
      );
    } finally {
      setCancelling(
        false,
      );
    }
  }

  async function acknowledgeAmendment(
    amendmentId: string,
  ) {
    if (
      amendmentBusy
    ) {
      return;
    }

    setAmendmentBusy(
      amendmentId,
    );

    setError('');

    try {
      await acknowledgeContractAmendment(
        amendmentId,
      );

      await load();

      Alert.alert(
        'Contract change acknowledged',
        'Caretake can continue reviewing this contract change once both parties have acknowledged it.',
      );
    } catch (
      err: unknown
    ) {
      setError(
        getUserErrorMessage(
          err,
          'We could not acknowledge this contract change.',
        ),
      );
    } finally {
      setAmendmentBusy(
        '',
      );
    }
  }

  function closeSessionModal() {
    if (sessionBusy) {
      return;
    }

    setSessionAction(
      null,
    );

    setSelectedSession(
      null,
    );

    setSessionReason(
      '',
    );

    setRequestedStartAt(
      '',
    );
  }

  function openSessionCancellation(
    session: ClientContractSession,
  ) {
    setSelectedSession(
      session,
    );

    setSessionReason(
      '',
    );

    setRequestedStartAt(
      '',
    );

    setSessionAction(
      'CANCEL',
    );
  }

  function openTimeChange(
    session: ClientContractSession,
  ) {
    setSelectedSession(
      session,
    );

    setSessionReason(
      '',
    );

    setRequestedStartAt(
      '',
    );

    setSessionAction(
      'TIME_CHANGE',
    );
  }

  async function submitSessionCancellation() {
    if (
      !contract ||
      !selectedSession ||
      sessionBusy
    ) {
      return;
    }

    const reason =
      sessionReason.trim();

    if (
      reason.length < 3
    ) {
      Alert.alert(
        'Reason required',
        'Enter a short reason for removing this care date.',
      );

      return;
    }

    setSessionBusy(
      true,
    );

    setError('');

    try {
      await cancelClientContractSession(
        contract.id,
        selectedSession.id,
        reason,
      );

      closeSessionModal();

      await load();

      Alert.alert(
        'Care date removed',
        'This occurrence has been removed from your contract schedule. The recurring contract remains unchanged.',
      );
    } catch (
      err: unknown
    ) {
      setError(
        getUserErrorMessage(
          err,
          'This care date could not be removed.',
        ),
      );
    } finally {
      setSessionBusy(
        false,
      );
    }
  }

  async function submitTimeChange() {
    if (
      !contract ||
      !selectedSession ||
      sessionBusy
    ) {
      return;
    }

    const clean =
      requestedStartAt.trim();

    if (!clean) {
      Alert.alert(
        'New time required',
        'Enter the requested start date and time.',
      );

      return;
    }

    const parsed =
      new Date(clean);

    if (
      Number.isNaN(
        parsed.getTime(),
      )
    ) {
      Alert.alert(
        'Invalid date and time',
        'Enter a valid date and time, for example 2026-09-12T14:00:00+03:00.',
      );

      return;
    }

    setSessionBusy(
      true,
    );

    setError('');

    try {
      await requestClientContractTimeChange(
        contract.id,
        selectedSession.id,
        parsed.toISOString(),
      );

      closeSessionModal();

      await load();

      Alert.alert(
        'Time change requested',
        'Your caretaker must accept the proposed time before it replaces the scheduled time.',
      );
    } catch (
      err: unknown
    ) {
      setError(
        getUserErrorMessage(
          err,
          'The time change could not be requested.',
        ),
      );
    } finally {
      setSessionBusy(
        false,
      );
    }
  }

  if (loading) {
    return (
      <View
        style={
          styles.center
        }
      >
        <ActivityIndicator
          color={
            theme.colors.primary
          }
        />

        <Text
          style={
            styles.loadingText
          }
        >
          Loading contract…
        </Text>
      </View>
    );
  }

  if (!contract) {
    return (
      <View
        style={
          styles.center
        }
      >
        <Text
          style={
            styles.unavailableTitle
          }
        >
          Contract unavailable
        </Text>

        <Text
          style={
            styles.unavailableText
          }
        >
          {error ||
            'We could not find this contract.'}
        </Text>

        <Pressable
          style={
            styles.primary
          }
          onPress={
            goBackFromContract
          }
        >
          <Text
            style={
              styles.primaryText
            }
          >
            Go Back
          </Text>
        </Pressable>
      </View>
    );
  }

  const caretaker =
    contract
      .primaryCaretaker
      ?.user;

  const caretakerName =
    caretaker
      ? `${caretaker.firstName} ${caretaker.lastName}`.trim()
      : 'Not assigned yet';

  const closed =
    [
      'CANCELLED',
      'TERMINATED',
      'COMPLETED',
    ].includes(
      contract.status,
    );

  const sessions =
    [...contract.sessions].sort(
      (
        left,
        right,
      ) =>
        new Date(
          left.scheduledStartAt,
        ).getTime() -
        new Date(
          right.scheduledStartAt,
        ).getTime(),
    );

  return (
    <>
      <ScrollView
        style={
          styles.screen
        }
        contentContainerStyle={
          styles.content
        }
        refreshControl={
          <RefreshControl
            refreshing={
              refreshing
            }
            onRefresh={() =>
              void load(
                true,
              )
            }
          />
        }
        showsVerticalScrollIndicator={
          false
        }
      >
        <View
          style={
            styles.header
          }
        >
          <Pressable
            style={
              styles.back
            }
            onPress={
            goBackFromContract
          }
          >
            <Text
              style={
                styles.backText
              }
            >
              ‹
            </Text>
          </Pressable>

          <Text
            style={
              styles.headerTitle
            }
          >
            Contract Details
          </Text>
        </View>

        {!!error && (
          <View
            style={
              styles.errorBox
            }
          >
            <Text
              style={
                styles.errorText
              }
            >
              {error}
            </Text>
          </View>
        )} 

        {contract.status ===
        'PENDING_STAFF_APPROVAL' ? (
          <View
            style={
              styles.pendingCard
            }
          >
            <Text
              style={
                styles.pendingTitle
              }
            >
              Waiting for CareTake approval
            </Text>

            <Text
              style={
                styles.pendingBody
              }
            >
              Your request is still visible while CareTake reviews it. You can preview the recipient, schedule, activities, location and agreed pricing below.
            </Text>
          </View>
        ) : null}

        
        {contract.status ===
        'PENDING_CLIENT_PAYMENT' ? (
          <View
            style={
              styles.paymentCard
            }
          >
            <View
              style={
                styles.paymentHeaderRow
              }
            >
              <View
                style={
                  styles.paymentHeaderCopy
                }
              >
                <Text
                  style={
                    styles.paymentEyebrow
                  }
                >
                  PAYMENT REQUIRED
                </Text>

                <Text
                  style={
                    styles.paymentTitle
                  }
                >
                  Fund your contract
                </Text>
              </View>

              <View
                style={
                  styles.secureBadge
                }
              >
                <Text
                  style={
                    styles.secureBadgeText
                  }
                >
                  SECURE
                </Text>
              </View>
            </View>

            <Text
              style={
                styles.paymentAmount
              }
            >
              {money(
                contract
                  .pricingSnapshot
                  ?.finalAmount,

                contract
                  .pricingSnapshot
                  ?.currency,
              )}
            </Text>

            <Text
              style={
                styles.paymentBody
              }
            >
              Pay the approved contract amount to CareTake before caretaker matching begins.
            </Text>

            <View
              style={
                styles.paymentMethodRow
              }
            >
              <View
                style={
                  styles.paymentMethodChip
                }
              >
                <Text
                  style={
                    styles.paymentMethodText
                  }
                >
                  ▣ Card
                </Text>
              </View>

              <View
                style={
                  styles.paymentMethodChip
                }
              >
                <Text
                  style={
                    styles.paymentMethodText
                  }
                >
                  MTN MoMo
                </Text>
              </View>

              <View
                style={
                  styles.paymentMethodChip
                }
              >
                <Text
                  style={
                    styles.paymentMethodText
                  }
                >
                  Airtel
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Review full contract payment"
              disabled={
                paymentBusy
              }
              onPress={() =>
                setShowPaymentSheet(
                  true,
                )
              }
              style={[
                styles.paymentButton,

                paymentBusy &&
                  styles.disabled,
              ]}
            >
              <Text
                style={
                  styles.paymentButtonText
                }
              >
                Review & Pay
              </Text>
            </Pressable>

            <Text
              style={
                styles.paymentHint
              }
            >
              CareTake marks this contract funded only after server-side payment verification.
            </Text>
          </View>
        ) : null}

        <View
          style={
            styles.hero
          }
        >
          <Text
            style={
              styles.code
            }
          >
            {
              contract.publicCode
            }
          </Text>

          <Text
            style={
              styles.recipient
            }
          >
            {
              contract.recipientName
            }
          </Text>

          <View
            style={
              styles.status
            }
          >
            <Text
              style={
                styles.statusText
              }
            >
              {statusLabel(
                contract.status,
              )}
            </Text>
          </View>
        </View>

        <Section
          title="Agreement"
        >
          <Row
            label="Service"
            value={
              contract.serviceType
                .split('_')
                .join(' ')
            }
          />

          <Row
            label="Frequency"
            value={
              contract.frequency ===
              'FIVE_DAYS_WEEK'
                ? '5 days / week'
                : '3 days / week'
            }
          />

          <Row
            label="Starts"
            value={formatDate(
              contract.startDate,
            )}
          />

          <Row
            label="Ends"
            value={formatDate(
              contract.endDate,
            )}
          />

          <Row
            label="Per day"
            value={durationLabel(
              contract.dailyDurationMinutes,
            )}
          />

          <Row
            label="Contract price"
            value={money(
              contract
                .pricingSnapshot
                ?.finalAmount,

              contract
                .pricingSnapshot
                ?.currency,
            )}
          />
        </Section>

        <Section
          title="Weekly schedule"
        >
          {contract.scheduleDays.map(
            day => (
              <View
                key={
                  day.id
                }
                style={
                  styles.scheduleRow
                }
              >
                <Text
                  style={
                    styles.scheduleDay
                  }
                >
                  {DAY_LABEL[
                    day.dayOfWeek
                  ] ??
                    day.dayOfWeek}
                </Text>

                <Text
                  style={
                    styles.scheduleTime
                  }
                >
                  {
                    day.startTime
                  }
                  {' · '}
                  {durationLabel(
                    day.durationMinutes,
                  )}
                </Text>
              </View>
            ),
          )}
        </Section>

        <Section
          title="Care details"
        >
          <Row
            label="Primary caretaker"
            value={
              caretakerName
            }
          />

          <Row
            label="Location"
            value={
              contract
                .serviceLocation
                ?.label ||
              contract
                .serviceLocation
                ?.addressText ||
              'Saved care location'
            }
          />

          <Text
            style={
              styles.label
            }
          >
            Activities
          </Text>

          <Text
            style={
              styles.body
            }
          >
            {contract.activityNames
              .length
              ? contract.activityNames.join(
                  ' • ',
                )
              : 'No activities listed.'}
          </Text>

          {!!contract.specialInstructions && (
            <>
              <Text
                style={
                  styles.label
                }
              >
                Special instructions
              </Text>

              <Text
                style={
                  styles.body
                }
              >
                {
                  contract.specialInstructions
                }
              </Text>
            </>
          )}
        </Section>

        <Section
          title="Care dates"
        >
          {sessions.length > 0 ? (
            <CareTakeScheduleOverview
              items={
                sessions.map(
                  session => ({
                    id:
                      session.id,

                    scheduledStartAt:
                      session.scheduledStartAt,

                    label:
                      statusLabel(
                        session.status,
                      ),

                    detail:
                      formatTime(
                        session.scheduledStartAt,
                      ) +
                      ' – ' +
                      formatTime(
                        session.scheduledEndAt,
                      ),

                    status:
                      session.status,
                  }),
                )
              }
              onOpenItem={
                sessionId =>
                  router.push({
                    pathname:
                      '/(client)/contracts/[contractId]/sessions/[sessionId]' as any,

                    params: {
                      contractId:
                        contract.id,

                      sessionId,

                      from:
                        'contract',
                    },
                  } as any)
              }
            />
          ) : null}
          {/*
           * CARETAKE_CLIENT_CONTRACT_UPFRONT_PAYMENT_UI_V1
           *
           * The old weekly client-payment screen is intentionally no longer
           * linked from an active contract. Base contract funding is upfront;
           * overtime remains handled separately at session level.
           */}
          {contract.status ===
          'ACTIVE' ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname:
                    '/(client)/contracts/[contractId]/manage-schedule',

                  params: {
                    contractId:
                      contract.id,
                  },
                })
              }
              style={
                styles.sessionSecondary
              }
            >
              <Text
                style={
                  styles.sessionSecondaryText
                }
              >
                Manage schedule
              </Text>
            </Pressable>
          ) : null}
          {sessions.length ===
          0 ? (
            <Text
              style={
                styles.body
              }
            >
              Upcoming care dates will
              appear here when the
              contract is activated.
            </Text>
          ) : (
            sessions.map(
              session => (
                <ContractSessionCard
                  key={
                    session.id
                  }
                  session={
                    session
                  }
                  onOpen={() =>
                    router.push({
                      pathname:
                        '/(client)/contracts/[contractId]/sessions/[sessionId]' as any,
                      params: {
                        contractId:
                          contract.id,
                        sessionId:
                          session.id,
                        from:
                          'contract',
                      },
                    } as any)
                  }
                  onCancel={() =>
                    openSessionCancellation(
                      session,
                    )
                  }
                  onTimeChange={() =>
                    openTimeChange(
                      session,
                    )
                  }
                />
              ),
            )
          )}
        </Section>

        {!!contract.amendments?.length ? (
          <Section
            title="Contract changes"
          >
            {contract.amendments.map(
              amendment => {
                const pending =
                  amendment.status ===
                  'PENDING';

                const acknowledged =
                  Boolean(
                    amendment.clientAcknowledgedAt,
                  );

                return (
                  <View
                    key={
                      amendment.id
                    }
                    style={
                      styles.sessionCard
                    }
                  >
                    <Text
                      style={
                        styles.sessionDate
                      }
                    >
                      {statusLabel(
                        amendment.status,
                      )}
                    </Text>

                    <Text
                      style={
                        styles.sessionMeta
                      }
                    >
                      {amendment.type
                        .replaceAll(
                          '_',
                          ' ',
                        )}
                      {' · '}
                      requested{' '}
                      {formatDate(
                        amendment.createdAt,
                      )}
                    </Text>

                    {amendment.reason ? (
                      <Text
                        style={
                          styles.body
                        }
                      >
                        {
                          amendment.reason
                        }
                      </Text>
                    ) : null}

                    {pending &&
                    !acknowledged ? (
                      <Pressable
                        disabled={
                          amendmentBusy ===
                          amendment.id
                        }
                        onPress={() =>
                          void acknowledgeAmendment(
                            amendment.id,
                          )
                        }
                        style={[
                          styles.sessionSecondary,
                          amendmentBusy ===
                            amendment.id &&
                            styles.disabled,
                        ]}
                      >
                        <Text
                          style={
                            styles.sessionSecondaryText
                          }
                        >
                          {amendmentBusy ===
                          amendment.id
                            ? 'Acknowledging...'
                            : 'Acknowledge change'}
                        </Text>
                      </Pressable>
                    ) : null}

                    {pending &&
                    acknowledged ? (
                      <Text
                        style={
                          styles.lockedText
                        }
                      >
                        You acknowledged this change.
                        Waiting for the caretaker
                        and Caretake review.
                      </Text>
                    ) : null}

                    {amendment.status ===
                      'REJECTED' &&
                    amendment.rejectionReason ? (
                      <Text
                        style={
                          styles.lockedText
                        }
                      >
                        {
                          amendment.rejectionReason
                        }
                      </Text>
                    ) : null}
                  </View>
                );
              },
            )}
          </Section>
        ) : null}

        {!closed && (
          <View
            style={
              styles.dangerArea
            }
          >
            {!showCancel ? (
              <Pressable
                style={
                  styles.dangerButton
                }
                onPress={() => {
  setShowCancel(
    true,
  );

  setCancelTouched(
    false,
  );

  setError('');
}}
              >
                <Text
                  style={
                    styles.dangerText
                  }
                >
                  Cancel contract
                </Text>
              </Pressable>
            ) : (
              <View
                style={
                  styles.cancelCard
                }
              >
                <Text
                  style={
                    styles.label
                  }
                >
                  Reason for cancellation
                </Text>

                <TextInput
                  value={
                    cancelReason
                  }
                  onChangeText={
                    value => {
                      setCancelReason(
                        value,
                      );

                      setCancelTouched(
                        true,
                      );
                    }
                  }
                  multiline
                  textAlignVertical="top"
                  placeholder="Tell Caretake why you need to cancel"
                  placeholderTextColor={
                    theme.colors
                      .textSecondary
                  }
                  style={
                    styles.cancelInput
                  }
                />

                <InlineFieldError
                  message={
                    cancelTouched
                      ? cancelReasonError
                      : ''
                  }
                />

                <View
                  style={
                    styles.cancelActions
                  }
                >
                  <Pressable
                    style={
                      styles.keepButton
                    }
                    onPress={() => {
                      setShowCancel(
                        false,
                      );

                      setCancelReason(
                        '',
                      );
                    }}
                  >
                    <Text
                      style={
                        styles.keepText
                      }
                    >
                      Keep contract
                    </Text>
                  </Pressable>

                  <Pressable
                    disabled={
                      cancelling ||
                      !!cancelReasonError
                    }
                    style={[
                      styles.dangerButton,
                      styles.cancelConfirm,
                      cancelling &&
                        styles.disabled,
                    ]}
                    onPress={() =>
                      void cancelContract()
                    }
                  >
                    <Text
                      style={
                        styles.dangerText
                      }
                    >
                      {cancelling
                        ? 'Cancelling...'
                        : 'Confirm'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <CareTakePaymentSheet
        visible={
          showPaymentSheet
        }
        title="Contract payment"
        subtitle={
          contract
            ? `Full upfront funding for contract ${contract.publicCode}.`
            : 'Full upfront contract funding.'
        }
        amount={
          money(
            contract
              ?.pricingSnapshot
              ?.finalAmount,

            contract
              ?.pricingSnapshot
              ?.currency,
          )
        }
        busy={
          paymentBusy
        }
        onClose={() =>
          setShowPaymentSheet(
            false,
          )
        }
        onContinue={() =>
          void payContract()
        }
      />

      <CareTakePaymentSheet
        visible={
          showPaymentSuccess
        }
        success
        title=""
        subtitle=""
        amount=""
        successTitle="Payment verified"
        successBody="CareTake has verified your contract payment. Caretaker matching can now continue."
        onClose={() =>
          setShowPaymentSuccess(
            false,
          )
        }
        onContinue={() => {}}
        onSuccessDone={() => {
          setShowPaymentSuccess(
            false,
          );

          void load();
        }}
      />

      <Modal
        visible={
          sessionAction !==
          null
        }
        transparent
        animationType="fade"
        onRequestClose={
          closeSessionModal
        }
      >
        <View
          style={
            styles.modalBackdrop
          }
        >
          <View
            style={
              styles.modalCard
            }
          >
            <Text
              style={
                styles.modalTitle
              }
            >
              {sessionAction ===
              'CANCEL'
                ? 'Remove care date'
                : 'Request time change'}
            </Text>

            {selectedSession ? (
              <View
                style={
                  styles.selectedDate
                }
              >
                <Text
                  style={
                    styles.selectedDateText
                  }
                >
                  {formatDateTime(
                    selectedSession
                      .scheduledStartAt,
                  )}
                </Text>

                <Text
                  style={
                    styles.selectedDateSubtext
                  }
                >
                  Until{' '}
                  {formatTime(
                    selectedSession
                      .scheduledEndAt,
                  )}
                </Text>
              </View>
            ) : null}

            {sessionAction ===
            'CANCEL' ? (
              <>
                <Text
                  style={
                    styles.modalBody
                  }
                >
                  This removes only this
                  care date. It does not
                  cancel or change the
                  recurring contract.
                </Text>

                <Text
                  style={
                    styles.policyText
                  }
                >
                  A care date can normally
                  be removed until 5 hours
                  before care starts.
                </Text>

                <TextInput
                  value={
                    sessionReason
                  }
                  onChangeText={
                    setSessionReason
                  }
                  editable={
                    !sessionBusy
                  }
                  multiline
                  maxLength={
                    500
                  }
                  textAlignVertical="top"
                  placeholder="Reason for removing this care date"
                  placeholderTextColor={
                    theme.colors
                      .textSecondary
                  }
                  style={
                    styles.modalInput
                  }
                />

                <Pressable
                  disabled={
                    sessionBusy
                  }
                  style={[
                    styles.modalDanger,
                    sessionBusy &&
                      styles.disabled,
                  ]}
                  onPress={() =>
                    void submitSessionCancellation()
                  }
                >
                  <Text
                    style={
                      styles.modalActionText
                    }
                  >
                    {sessionBusy
                      ? 'Removing...'
                      : 'Remove this care date'}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text
                  style={
                    styles.modalBody
                  }
                >
                  Request a different
                  start time for this
                  occurrence only. The
                  caretaker must accept
                  the proposed time.
                </Text>

                <Text
                  style={
                    styles.inputLabel
                  }
                >
                  New start date and time
                </Text>

                <TextInput
                  value={
                    requestedStartAt
                  }
                  onChangeText={
                    setRequestedStartAt
                  }
                  editable={
                    !sessionBusy
                  }
                  autoCapitalize="none"
                  autoCorrect={
                    false
                  }
                  placeholder="2026-09-12T14:00:00+03:00"
                  placeholderTextColor={
                    theme.colors
                      .textSecondary
                  }
                  style={
                    styles.singleInput
                  }
                />

                <Text
                  style={
                    styles.inputHelp
                  }
                >
                  Use an ISO date/time with
                  Uganda offset +03:00.
                </Text>

                <Pressable
                  disabled={
                    sessionBusy
                  }
                  style={[
                    styles.modalPrimary,
                    sessionBusy &&
                      styles.disabled,
                  ]}
                  onPress={() =>
                    void submitTimeChange()
                  }
                >
                  <Text
                    style={
                      styles.modalActionText
                    }
                  >
                    {sessionBusy
                      ? 'Sending...'
                      : 'Request time change'}
                  </Text>
                </Pressable>
              </>
            )}

            <Pressable
              disabled={
                sessionBusy
              }
              style={
                styles.modalCancel
              }
              onPress={
                closeSessionModal
              }
            >
              <Text
                style={
                  styles.modalCancelText
                }
              >
                Close
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function ContractSessionCard({
  session,
  onOpen,
  onCancel,
  onTimeChange,
}: {
  session:
    ClientContractSession;

  onOpen:
    () => void;

  onCancel:
    () => void;

  onTimeChange:
    () => void;
}) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const terminal =
    isTerminalSession(
      session.status,
    );

  const canCancel =
    session.canClientCancel ===
      true &&
    !terminal;

  const canRequestTimeChange =
    session.actions
      ?.canRequestTimeChange ??
    (
      !terminal &&
      session.status !==
        'RELIEF_REQUESTED' &&
      session.status !==
        'RELIEF_MATCHING' &&
      session.status !==
        'TIME_CHANGE_REQUESTED' &&
      !session.booking
    );

  return (
    <View
      style={
        styles.sessionCard
      }
    >
      <View
        style={
          styles.sessionTop
        }
      >
        <View
          style={
            styles.sessionCopy
          }
        >
          <Text
            style={
              styles.sessionDate
            }
          >
            {formatDateTime(
              session.scheduledStartAt,
            )}
          </Text>

          <Text
            style={
              styles.sessionEnd
            }
          >
            Until{' '}
            {formatTime(
              session.scheduledEndAt,
            )}
          </Text>
        </View>

        <View
          style={
            styles.sessionStatusBadge
          }
        >
          <Text
            style={
              styles.sessionStatusText
            }
          >
            {statusLabel(
              session.status,
            )}
          </Text>
        </View>
      </View>

      {!!session.assignedCaretaker && (
        <Text
          style={
            styles.sessionMeta
          }
        >
          Caretaker:{' '}
          {
            session
              .assignedCaretaker
              .user.firstName
          }{' '}
          {
            session
              .assignedCaretaker
              .user.lastName
          }
        </Text>
      )}

      {!!session.booking && (
        <Text
          style={
            styles.bookingCode
          }
        >
          Care request{' '}
          {
            session
              .booking
              .publicCode
          }
        </Text>
      )}

      <Pressable
        onPress={
          onOpen
        }
        style={
          styles.sessionSecondary
        }
      >
        <Text
          style={
            styles.sessionSecondaryText
          }
        >
          View details
        </Text>
      </Pressable>

      {canCancel ||
      canRequestTimeChange ? (
        <View
          style={
            styles.sessionActions
          }
        >
          {canRequestTimeChange ? (
            <Pressable
              onPress={
                onTimeChange
              }
              style={
                styles.sessionSecondary
              }
            >
              <Text
                style={
                  styles.sessionSecondaryText
                }
              >
                Change time
              </Text>
            </Pressable>
          ) : null}

          {canCancel ? (
            <Pressable
              onPress={
                onCancel
              }
              style={
                styles.sessionDanger
              }
            >
              <Text
                style={
                  styles.sessionDangerText
                }
              >
                Remove date
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {!terminal &&
      session.canClientCancel ===
        false &&
      session.cancellationCutoffAt ? (
        <Text
          style={
            styles.lockedText
          }
        >
          This care date is inside the
          cancellation window and can no
          longer be removed normally.
        </Text>
      ) : null}
    </View>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  return (
    <View
      style={
        styles.section
      }
    >
      <Text
        style={
          styles.sectionTitle
        }
      >
        {title}
      </Text>

      {children}
    </View>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  return (
    <View
      style={
        styles.row
      }
    >
      <Text
        style={
          styles.rowLabel
        }
      >
        {label}
      </Text>

      <Text
        style={
          styles.rowValue
        }
      >
        {value}
      </Text>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },

    content: {
      paddingBottom: 120,
    },

    center: {
      flex: 1,
      padding: 24,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      backgroundColor:
        theme.colors.background,
    },

    loadingText: {
    ...careTypography.body,
      color:
        theme.colors.textSecondary,
    },

    header: {
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },

    back: {
      width: 42,
      height: 42,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    backText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    headerTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    paymentCard: {
      marginHorizontal: 20,
      marginTop: 8,
      padding: 18,
      borderRadius: 22,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.background,
    },

    paymentHeaderRow: {
      flexDirection:
        'row',

      alignItems:
        'flex-start',

      justifyContent:
        'space-between',

      gap:
        12,
    },

    paymentHeaderCopy: {
      flex:
        1,
    },

    secureBadge: {
      paddingHorizontal:
        9,

      paddingVertical:
        6,

      borderRadius:
        999,

      backgroundColor:
        theme.colors.primarySoft,
    },

    secureBadgeText: {
      ...careTypography.label,

      color:
        theme.colors.primary,
    },

    paymentEyebrow: {
      ...careTypography.label,
      color:
        theme.colors.primary,
    },

    paymentTitle: {
      ...careTypography.headline,
      marginTop: 5,
      color:
        theme.colors.text,
    },

    paymentAmount: {
      ...careTypography.titleLarge,
      marginTop: 8,
      color:
        theme.colors.primary,
    },

    paymentBody: {
      ...careTypography.body,
      marginTop: 8,
      color:
        theme.colors.textSecondary,
    },

    paymentMethods: {
      ...careTypography.caption,
      marginTop: 8,
      color:
        theme.colors.text,
    },

    paymentMethodRow: {
      marginTop:
        14,

      flexDirection:
        'row',

      flexWrap:
        'wrap',

      gap:
        8,
    },

    paymentMethodChip: {
      paddingHorizontal:
        11,

      paddingVertical:
        8,

      borderRadius:
        12,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    paymentMethodText: {
      ...careTypography.caption,

      color:
        theme.colors.text,
    },

    paymentButton: {
      minHeight: 52,
      marginTop: 16,
      paddingHorizontal: 16,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primary,
    },

    paymentButtonText: {
      ...careTypography.button,
      color:
        theme.colors.textInverse,
    },

    paymentHint: {
      ...careTypography.caption,
      marginTop: 10,
      color:
        theme.colors.textSecondary,
    },

    hero: {
      marginHorizontal: 20,
      marginTop: 8,
      padding: 18,
      borderRadius: 23,
      backgroundColor:
        theme.colors.primarySoft,
      gap: 5,
    },

    code: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    recipient: {
    ...careTypography.body,
      color:
        theme.colors.text,
    },

    status: {
      alignSelf: 'flex-start',
      marginTop: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor:
        theme.colors.surface,
    },

    statusText: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    section: {
      marginHorizontal: 20,
      marginTop: 12,
      padding: 16,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      gap: 10,
    },

    sectionTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    row: {
      flexDirection: 'row',
      gap: 12,
      paddingVertical: 4,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      borderBottomColor:
        theme.colors.border,
    },

    rowLabel: {
    ...careTypography.label,
      flex: 1,
      color:
        theme.colors.textSecondary,
    },

    rowValue: {
    ...careTypography.body,
      flex: 1.4,
      color:
        theme.colors.text,
      textAlign: 'right',
    },

    label: {
    ...careTypography.label,
      color:
        theme.colors.text,
    },

    body: {
    ...careTypography.body,
      color:
        theme.colors.textSecondary,
    },

    scheduleRow: {
      flexDirection: 'row',
      justifyContent:
        'space-between',
      gap: 10,
    },

    scheduleDay: {
    ...careTypography.body,
      color:
        theme.colors.text,
    },

    scheduleTime: {
    ...careTypography.caption,
      color:
        theme.colors.textSecondary,
    },

    sessionCard: {
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.background,
    },

    sessionTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },

    sessionCopy: {
      flex: 1,
    },

    sessionDate: {
    ...careTypography.caption,
      color:
        theme.colors.text,
    },

    sessionEnd: {
    ...careTypography.body,
      marginTop: 3,
      color:
        theme.colors.textSecondary,
    },

    sessionStatusBadge: {
      maxWidth: 125,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor:
        theme.colors.primarySoft,
    },

    sessionStatusText: {
    ...careTypography.label,
      color:
        theme.colors.primary,
      textAlign: 'center',
    },

    sessionMeta: {
    ...careTypography.caption,
      marginTop: 9,
      color:
        theme.colors.textSecondary,
    },

    bookingCode: {
    ...careTypography.label,
      marginTop: 5,
      color:
        theme.colors.primary,
    },

    sessionActions: {
      marginTop: 12,
      flexDirection: 'row',
      gap: 8,
    },

    sessionSecondary: {
      flex: 1,
      minHeight: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primarySoft,
    },

    sessionSecondaryText: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    sessionDanger: {
      flex: 1,
      minHeight: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
    },

    sessionDangerText: {
    ...careTypography.body,
      color:
        theme.colors.danger,
    },

    lockedText: {
    ...careTypography.body,
      marginTop: 10,
      color:
        theme.colors.textTertiary,
    },

    dangerArea: {
      marginHorizontal: 20,
      marginTop: 16,
    },

    dangerButton: {
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: 15,
      backgroundColor:
        theme.colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },

    dangerText: {
    ...careTypography.body,
      color: theme.colors.textInverse,
    },

    cancelCard: {
      padding: 16,
      borderRadius: 20,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      gap: 10,
    },

    cancelInput: {
      minHeight: 90,
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.background,
      color:
        theme.colors.text,
    },

    cancelActions: {
      flexDirection: 'row',
      gap: 8,
    },

    keepButton: {
      flex: 1,
      minHeight: 48,
      borderRadius: 15,
      backgroundColor:
        theme.colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    keepText: {
    ...careTypography.body,
      color:
        theme.colors.primary,
    },

    cancelConfirm: {
      flex: 1,
    },

    pendingCard: {
      padding:
        16,

      borderRadius:
        16,

      backgroundColor:
        theme.colors.primarySoft,

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,
    },

    pendingTitle: {
      ...careTypography.headline,

      color:
        theme.colors.text,
    },

    pendingBody: {
      ...careTypography.body,

      color:
        theme.colors.textSecondary,

      marginTop:
        6,

      lineHeight:
        20,
    },

    errorBox: {
      marginHorizontal: 20,
      marginTop: 8,
      padding: 13,
      borderRadius: 14,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
    },

    errorText: {
    ...careTypography.body,
      color:
        theme.colors.danger,
    },

    unavailableTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    unavailableText: {
    ...careTypography.body,
      color:
        theme.colors.textSecondary,
      textAlign: 'center',
    },

    primary: {
      minHeight: 48,
      minWidth: 160,
      borderRadius: 15,
      backgroundColor:
        theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },

    primaryText: {
    ...careTypography.button,
      color: theme.colors.textInverse,
    },

    modalBackdrop: {
      flex: 1,
      padding: 20,
      justifyContent: 'center',
      backgroundColor:
        'rgba(21,21,33,0.38)',
    },

    modalCard: {
      padding: 18,
      borderRadius: 22,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    modalTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    modalBody: {
    ...careTypography.body,
      marginTop: 10,
      color:
        theme.colors.textSecondary,
    },

    selectedDate: {
      marginTop: 13,
      padding: 12,
      borderRadius: 13,
      backgroundColor:
        theme.colors.primarySoft,
    },

    selectedDateText: {
    ...careTypography.caption,
      color:
        theme.colors.text,
    },

    selectedDateSubtext: {
    ...careTypography.caption,
      marginTop: 3,
      color:
        theme.colors.textSecondary,
    },

    policyText: {
    ...careTypography.body,
      marginTop: 8,
      color:
        theme.colors.warning,
    },

    inputLabel: {
    ...careTypography.label,
      marginTop: 14,
      color:
        theme.colors.text,
    },

    modalInput: {
      minHeight: 100,
      marginTop: 14,
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.background,
      color:
        theme.colors.text,
    },

    singleInput: {
      minHeight: 48,
      marginTop: 8,
      paddingHorizontal: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.background,
      color:
        theme.colors.text,
    },

    inputHelp: {
    ...careTypography.body,
      marginTop: 6,
      color:
        theme.colors.textTertiary,
    },

    modalPrimary: {
      minHeight: 50,
      marginTop: 14,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primary,
    },

    modalDanger: {
      minHeight: 50,
      marginTop: 14,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.danger,
    },

    modalActionText: {
    ...careTypography.button,
      color: theme.colors.textInverse,
    },

    modalCancel: {
      minHeight: 48,
      marginTop: 9,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },

    modalCancelText: {
    ...careTypography.body,
      color:
        theme.colors.text,
    },

    disabled: {
      opacity: 0.5,
    },
  }); }
