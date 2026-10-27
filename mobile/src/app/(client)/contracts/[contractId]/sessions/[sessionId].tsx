import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  approveClientContractRelief,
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
  initiateContractOvertimePayment,
} from '@/lib/finance-api';

import {
  ContractScheduleSheet,
} from '@/features/contracts/schedule/ContractScheduleSheet';

import {
  createUgandaInstant,
  kampalaDateKey,
  kampalaTimeKey,
} from '@/features/contracts/schedule/calendar-utils';

function humanize(
  value?: string | null,
) {
  if (!value) {
    return '—';
  }

  return value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(
      part =>
        part.charAt(0)
          .toUpperCase() +
        part.slice(1),
    )
    .join(' ');
}

function formatDate(
  value: string,
) {
  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        'Africa/Kampala',

      weekday:
        'long',

      day:
        'numeric',

      month:
        'long',

      year:
        'numeric',
    },
  ).format(
    new Date(value),
  );
}

function formatTime(
  value: string,
) {
  return new Intl.DateTimeFormat(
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
    new Date(value),
  );
}

function formatMoney(
  amount: number,
  currency = 'UGX',
) {
  return new Intl.NumberFormat(
    'en-UG',
    {
      style:
        'currency',

      currency,

      maximumFractionDigits:
        0,
    },
  ).format(
    amount,
  );
}

function durationLabel(
  start: string,
  end: string,
) {
  const minutes =
    Math.max(
      0,
      Math.round(
        (
          new Date(
            end,
          ).getTime() -
          new Date(
            start,
          ).getTime()
        ) /
          60000,
      ),
    );

  const hours =
    Math.floor(
      minutes /
        60,
    );

  const rest =
    minutes %
    60;

  if (
    hours &&
    rest
  ) {
    return `${hours}h ${rest}m`;
  }

  if (hours) {
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }

  return `${rest} min`;
}

function canChangeSchedule(
  session:
    ClientContractSession,
) {
  if (
    session.booking
  ) {
    return false;
  }

  return ![
    'CANCELLED_BY_CLIENT',
    'SERVICE_FAILURE',
    'COMPLETED',
    'RELIEF_REQUESTED',
    'RELIEF_MATCHING',
    'TIME_CHANGE_REQUESTED',
  ].includes(
    session.status,
  );
}

export default function ClientContractSessionDetailScreen() {
  const theme =
    useCaretakeTheme();

  const styles =
    createStyles(
      theme,
    );

  const params =
    useLocalSearchParams<{
      contractId?:
        | string
        | string[];

      sessionId?:
        | string
        | string[];
      from?: string | string[];
    }>();

  const contractId =
    useMemo(
      () => {
        const raw =
          Array.isArray(
            params.contractId,
          )
            ? params.contractId[0]
            : params.contractId;

        return (
          raw?.trim() ??
          ''
        );
      },
      [
        params.contractId,
      ],
    );

  const sessionId =
    useMemo(
      () => {
        const raw =
          Array.isArray(
            params.sessionId,
          )
            ? params.sessionId[0]
            : params.sessionId;

        return (
          raw?.trim() ??
          ''
        );
      },
      [
        params.sessionId,
      ],
    );


  const navigationFrom =
    useMemo(() => {
      const raw =
        Array.isArray(params.from)
          ? params.from[0]
          : params.from;

      return raw ?? '';
    }, [params.from]);

  function goBackFromSession() {
    if (navigationFrom === 'contract') {
      router.replace({
        pathname:
          '/(client)/contracts/[contractId]' as any,
        params: {
          contractId,
          from: 'recurring',
        },
      } as any);

      return;
    }

    router.replace(
      '/(client)/activity' as any,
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
    careSession,
    setCareSession,
  ] =
    useState<
      ClientContractSession | null
    >(null);

  const [
    loading,
    setLoading,
  ] =
    useState(
      true,
    );

  const [
    busy,
    setBusy,
  ] =
    useState(
      false,
    );

  const [
    error,
    setError,
  ] =
    useState('');

  const [
    schedulerOpen,
    setSchedulerOpen,
  ] =
    useState(
      false,
    );

  const load =
    useCallback(
      async () => {
        if (
          !contractId ||
          !sessionId
        ) {
          setError(
            'Invalid contract session.',
          );

          setLoading(
            false,
          );

          return;
        }

        setLoading(
          true,
        );

        setError('');

        try {
          const response =
            await getClientContract(
              contractId,
            );

          const nextContract =
            response.data;

          const nextSession =
            nextContract.sessions.find(
              item =>
                item.id ===
                sessionId,
            );

          setContract(
            nextContract,
          );

          setCareSession(
            nextSession ??
            null,
          );

          if (
            !nextSession
          ) {
            setError(
              'This care session could not be found.',
            );
          }
        } catch (err) {
          setError(
            getUserErrorMessage(
              err,
              'We could not load this care session.',
            ),
          );
        } finally {
          setLoading(
            false,
          );
        }
      },
      [
        contractId,
        sessionId,
      ],
    );

  useFocusEffect(
    useCallback(
      () => {
        void load();

        return undefined;
      },
      [
        load,
      ],
    ),
  );

  async function approveRelief() {
    if (
      !contract ||
      !careSession ||
      busy
    ) {
      return;
    }

    setBusy(
      true,
    );

    setError('');

    try {
      await approveClientContractRelief(
        contract.id,
        careSession.id,
      );

      await load();

      Alert.alert(
        'Replacement approved',
        'The replacement caretaker has been approved for this care session.',
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'We could not approve this replacement caretaker.',
        ),
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  async function applyScheduleChange(
    value: {
      date:
        string;

      time:
        string;
    },
  ) {
    if (
      !contract ||
      !careSession ||
      busy
    ) {
      return;
    }

    setBusy(
      true,
    );

    setError('');

    try {
      const requestedStartAt =
        createUgandaInstant(
          value.date,
          value.time,
        );

      await requestClientContractTimeChange(
        contract.id,
        careSession.id,
        requestedStartAt.toISOString(),
      );

      setSchedulerOpen(
        false,
      );

      await load();

      Alert.alert(
        'Schedule change requested',
        'The caretaker has been asked to confirm the new date and time.',
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'The schedule change could not be requested.',
        ),
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  async function payOvertime() {
    const overtime =
      careSession
        ?.overtimeCharge;

    if (
      !overtime ||
      busy
    ) {
      return;
    }

    if (
      overtime.status ===
      'PAID'
    ) {
      return;
    }

    setBusy(
      true,
    );

    setError('');

    try {
      const response =
        await initiateContractOvertimePayment(
          overtime.id,
        );

      const checkoutUrl =
        response
          .data
          ?.checkoutUrl;

      if (!checkoutUrl) {
        throw new Error(
          'The payment checkout could not be opened.',
        );
      }

      const supported =
        await Linking.canOpenURL(
          checkoutUrl,
        );

      if (!supported) {
        throw new Error(
          'This payment link cannot be opened on this device.',
        );
      }

      await Linking.openURL(
        checkoutUrl,
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'We could not start the overtime payment.',
        ),
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  if (
    loading
  ) {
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
          Loading care session…
        </Text>
      </View>
    );
  }

  if (
    !contract ||
    !careSession
  ) {
    return (
      <View
        style={
          styles.center
        }
      >
        <Text
          style={
            styles.emptyTitle
          }
        >
          Session unavailable
        </Text>

        <Text
          style={
            styles.emptyBody
          }
        >
          {error ||
            'This contract session is no longer available.'}
        </Text>

        <Pressable
          onPress={
            goBackFromSession
          }
          style={
            styles.secondaryButton
          }
        >
          <Text
            style={
              styles.secondaryText
            }
          >
            Go back
          </Text>
        </Pressable>
      </View>
    );
  }

  const caretakerName =
    contract
      .primaryCaretaker
      ?.user
    ? [
        contract
          .primaryCaretaker
          .user
          .firstName,

        contract
          .primaryCaretaker
          .user
          .lastName,
      ]
        .filter(
          Boolean,
        )
        .join(' ')
    : 'Not assigned';

  const location =
    contract
      .serviceLocation
      ?.label ||
    contract
      .serviceLocation
      ?.addressText ||
    'Care location';

  const scheduleEditable =
    canChangeSchedule(
      careSession,
    );

  const occupiedDates =
    contract.sessions
      .filter(
        item =>
          item.id !==
          careSession.id,
      )
      .map(
        item =>
          kampalaDateKey(
            item.scheduledStartAt,
          ),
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
      >
        <View
          style={
            styles.header
          }
        >
          <Pressable
            onPress={
              goBackFromSession
            }
            style={
              styles.back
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

          <View
            style={
              styles.headerCopy
            }
          >
            <Text
              style={
                styles.eyebrow
              }
            >
              CONTRACT SESSION
            </Text>

            <Text
              style={
                styles.title
              }
            >
              Care session details
            </Text>
          </View>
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

        <View
          style={
            styles.hero
          }
        >
          <View
            style={
              styles.heroTop
            }
          >
            <View
              style={
                styles.flex
              }
            >
              <Text
                style={
                  styles.service
                }
              >
                {humanize(
                  contract.serviceType,
                )}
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
            </View>

            <View
              style={
                styles.statusPill
              }
            >
              <Text
                style={
                  styles.statusText
                }
              >
                {humanize(
                  careSession.status,
                )}
              </Text>
            </View>
          </View>

          <Text
            style={
              styles.contractCode
            }
          >
            {
              contract.publicCode
            }
          </Text>
        </View>

        <View
          style={
            styles.card
          }
        >
          <Text
            style={
              styles.sectionTitle
            }
          >
            Schedule
          </Text>

          <Row
            label="Date"
            value={formatDate(
              careSession.scheduledStartAt,
            )}
          />

          <Row
            label="Time"
            value={
              `${formatTime(
                careSession.scheduledStartAt,
              )} – ${formatTime(
                careSession.scheduledEndAt,
              )}`
            }
          />

          <Row
            label="Duration"
            value={durationLabel(
              careSession.scheduledStartAt,
              careSession.scheduledEndAt,
            )}
          />

          {careSession.proposedStartAt ? (
            <View
              style={
                styles.notice
              }
            >
              <Text
                style={
                  styles.noticeTitle
                }
              >
                Schedule change pending
              </Text>

              <Text
                style={
                  styles.noticeBody
                }
              >
                Proposed:{' '}
                {formatDate(
                  careSession.proposedStartAt,
                )}
                {' · '}
                {formatTime(
                  careSession.proposedStartAt,
                )}
                {careSession.proposedEndAt
                  ? ` – ${formatTime(
                      careSession.proposedEndAt,
                    )}`
                  : ''}
              </Text>
            </View>
          ) : null}

          {careSession.timeChangeAcceptedAt ? (
            <View
              style={
                styles.acceptedNotice
              }
            >
              <Text
                style={
                  styles.acceptedTitle
                }
              >
                Schedule change accepted
              </Text>

              <Text
                style={
                  styles.acceptedBody
                }
              >
                Your caretaker accepted the requested schedule.
              </Text>

              <View
                style={
                  styles.responseSchedule
                }
              >
                <Text
                  style={
                    styles.responseScheduleLabel
                  }
                >
                  Current schedule
                </Text>

                <Text
                  style={
                    styles.responseScheduleValue
                  }
                >
                  {formatDate(
                    careSession.scheduledStartAt,
                  )}
                  {' · '}
                  {formatTime(
                    careSession.scheduledStartAt,
                  )}
                  {' – '}
                  {formatTime(
                    careSession.scheduledEndAt,
                  )}
                </Text>
              </View>

              <Text
                style={
                  styles.responseMeta
                }
              >
                Accepted{' '}
                {formatDate(
                  careSession.timeChangeAcceptedAt,
                )}
                {' · '}
                {formatTime(
                  careSession.timeChangeAcceptedAt,
                )}
              </Text>
            </View>
          ) : null}

          {careSession.timeChangeRejectedAt &&
          careSession.timeChangeRejectionReason ? (
            <View
              style={
                styles.rejectionNotice
              }
            >
              <Text
                style={
                  styles.rejectionTitle
                }
              >
                Original schedule kept
              </Text>

              <Text
                style={
                  styles.rejectionBody
                }
              >
                Your caretaker could not accept the proposed change.
              </Text>

              <View
                style={
                  styles.caretakerMessage
                }
              >
                <Text
                  style={
                    styles.caretakerMessageLabel
                  }
                >
                  Caretaker's message
                </Text>

                <Text
                  style={
                    styles.caretakerMessageText
                  }
                >
                  {
                    careSession.timeChangeRejectionReason
                  }
                </Text>
              </View>

              <View
                style={
                  styles.responseSchedule
                }
              >
                <Text
                  style={
                    styles.responseScheduleLabel
                  }
                >
                  Current schedule
                </Text>

                <Text
                  style={
                    styles.responseScheduleValue
                  }
                >
                  {formatDate(
                    careSession.scheduledStartAt,
                  )}
                  {' · '}
                  {formatTime(
                    careSession.scheduledStartAt,
                  )}
                  {' – '}
                  {formatTime(
                    careSession.scheduledEndAt,
                  )}
                </Text>
              </View>

              <Text
                style={
                  styles.responseMeta
                }
              >
                Response received{' '}
                {formatDate(
                  careSession.timeChangeRejectedAt,
                )}
                {' · '}
                {formatTime(
                  careSession.timeChangeRejectedAt,
                )}
              </Text>
            </View>
          ) : null}

          {scheduleEditable ? (
            <Pressable
              disabled={
                busy
              }
              onPress={() =>
                setSchedulerOpen(
                  true,
                )
              }
              style={
                styles.changeButton
              }
            >
              <View
                style={
                  styles.changeButtonCopy
                }
              >
                <Text
                  style={
                    styles.changeTitle
                  }
                >
                  Change schedule
                </Text>

                <Text
                  style={
                    styles.changeBody
                  }
                >
                  Choose another date or start time
                </Text>
              </View>

              <Text
                style={
                  styles.changeArrow
                }
              >
                ›
              </Text>
            </Pressable>
          ) : careSession.status ===
            'TIME_CHANGE_REQUESTED' ? (
            <Text
              style={
                styles.lockHint
              }
            >
              A schedule change is already awaiting caretaker confirmation.
            </Text>
          ) : careSession.booking ? (
            <Text
              style={
                styles.lockHint
              }
            >
              This session has already entered the operational care workflow, so its schedule can no longer be changed here.
            </Text>
          ) : null}
        </View>

        {careSession.status ===
          'RELIEF_REQUESTED' ? (
          <View
            style={
              styles.reliefCard
            }
          >
            <Text
              style={
                styles.reliefEyebrow
              }
            >
              RELIEF REQUEST
            </Text>

            <Text
              style={
                styles.reliefTitle
              }
            >
              Replacement caretaker needed
            </Text>

            <Text
              style={
                styles.reliefBody
              }
            >
              Your current caretaker requested relief for this care session. Caretake is finding an eligible replacement.
            </Text>

            {careSession.reliefRequestReason ? (
              <View
                style={
                  styles.reliefReasonBox
                }
              >
                <Text
                  style={
                    styles.reliefLabel
                  }
                >
                  Caretaker's reason
                </Text>

                <Text
                  style={
                    styles.reliefReason
                  }
                >
                  {
                    careSession.reliefRequestReason
                  }
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {careSession.status ===
          'RELIEF_MATCHING' &&
        careSession.proposedReliefCaretaker ? (
          <View
            style={
              styles.reliefCard
            }
          >
            <Text
              style={
                styles.reliefEyebrow
              }
            >
              ACTION REQUIRED
            </Text>

            <Text
              style={
                styles.reliefTitle
              }
            >
              Replacement caretaker proposed
            </Text>

            <Text
              style={
                styles.reliefBody
              }
            >
              Caretake found a replacement for this session. Review the caretaker below before approving the change.
            </Text>

            <View
              style={
                styles.reliefCaretakerBox
              }
            >
              <Text
                style={
                  styles.reliefCaretakerName
                }
              >
                {[
                  careSession
                    .proposedReliefCaretaker
                    .user
                    .firstName,

                  careSession
                    .proposedReliefCaretaker
                    .user
                    .lastName,
                ]
                  .filter(
                    Boolean,
                  )
                  .join(' ')}
              </Text>

              <Text
                style={
                  styles.reliefCaretakerCode
                }
              >
                {
                  careSession
                    .proposedReliefCaretaker
                    .publicCode
                }
              </Text>
            </View>

            {careSession.reliefRequestReason ? (
              <View
                style={
                  styles.reliefReasonBox
                }
              >
                <Text
                  style={
                    styles.reliefLabel
                  }
                >
                  Original caretaker's reason
                </Text>

                <Text
                  style={
                    styles.reliefReason
                  }
                >
                  {
                    careSession.reliefRequestReason
                  }
                </Text>
              </View>
            ) : null}

            <Pressable
              disabled={
                busy
              }
              onPress={() =>
                void approveRelief()
              }
              style={[
                styles.reliefApproveButton,

                busy &&
                  styles.reliefDisabled,
              ]}
            >
              {busy ? (
                <ActivityIndicator
                  color={
                    theme.colors.textInverse
                  }
                />
              ) : (
                <Text
                  style={
                    styles.reliefApproveText
                  }
                >
                  Approve replacement
                </Text>
              )}
            </Pressable>
          </View>
        ) : null}

        {careSession.reliefApprovedAt &&
        careSession.isReliefCaretaker ? (
          <View
            style={
              styles.reliefApprovedCard
            }
          >
            <Text
              style={
                styles.reliefApprovedTitle
              }
            >
              Replacement confirmed
            </Text>

            <Text
              style={
                styles.reliefApprovedBody
              }
            >
              A relief caretaker is confirmed for this care session.
            </Text>
          </View>
        ) : null}

        <View
          style={
            styles.card
          }
        >
          <Text
            style={
              styles.sectionTitle
            }
          >
            Care details
          </Text>

          <Row
            label="Recipient"
            value={
              contract.recipientName
            }
          />

          <Row
            label="Caretaker"
            value={
              caretakerName
            }
          />

          <Row
            label="Location"
            value={
              location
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
        </View>

        {careSession.booking ? (
          <View
            style={
              styles.card
            }
          >
            <Text
              style={
                styles.sectionTitle
              }
            >
              Operational care
            </Text>

            <Row
              label="Booking"
              value={
                careSession.booking
                  .publicCode
              }
            />

            <Row
              label="Status"
              value={humanize(
                careSession.booking
                  .status,
              )}
            />
          </View>
        ) : null}

        {/* CONTRACT_OVERTIME_PAYMENT_CARD_V1 */}
        {careSession.overtimeCharge &&
        careSession.overtimeCharge.status !==
          'NOT_REQUIRED' &&
        careSession.overtimeCharge.status !==
          'CANCELLED' ? (
          <View
            style={
              styles.overtimeCard
            }
          >
            <View
              style={
                styles.overtimeHeader
              }
            >
              <View
                style={
                  styles.flex
                }
              >
                <Text
                  style={
                    styles.sectionTitle
                  }
                >
                  Extra care time
                </Text>

                <Text
                  style={
                    styles.overtimeDescription
                  }
                >
                  This session continued beyond the included care period.
                </Text>
              </View>

              <View
                style={[
                  styles.overtimeStatusPill,

                  careSession
                    .overtimeCharge
                    .status ===
                  'PAID'
                    ? styles.overtimePaidPill
                    : null,
                ]}
              >
                <Text
                  style={
                    careSession
                      .overtimeCharge
                      .status ===
                    'PAID'
                      ? styles.overtimePaidText
                      : styles.overtimeStatusText
                  }
                >
                  {careSession
                    .overtimeCharge
                    .status ===
                  'PAID'
                    ? 'Paid'
                    : careSession
                        .overtimeCharge
                        .status ===
                      'PENDING_PAYMENT'
                      ? 'Payment pending'
                      : 'Payment required'}
                </Text>
              </View>
            </View>

            {careSession
              .booking
              ?.session
              ?.actualWorkedSeconds !=
            null ? (
              <Row
                label="Actual care"
                value={durationLabel(
                  careSession.scheduledStartAt,
                  new Date(
                    new Date(
                      careSession
                        .scheduledStartAt,
                    ).getTime() +
                      careSession
                        .booking
                        .session
                        .actualWorkedSeconds *
                        1000,
                  ).toISOString(),
                )}
              />
            ) : null}

            <Row
              label="Extra time"
              value={
                careSession
                  .overtimeCharge
                  .billableMinutes >=
                60
                  ? `${Math.floor(
                      careSession
                        .overtimeCharge
                        .billableMinutes /
                        60,
                    )}h ${careSession
                      .overtimeCharge
                      .billableMinutes %
                    60}m`
                  : `${careSession
                      .overtimeCharge
                      .billableMinutes} min`
              }
            />

            <Row
              label="Rate"
              value={
                `${formatMoney(
                  careSession
                    .overtimeCharge
                    .overtimeHourlyRate,
                  careSession
                    .overtimeCharge
                    .currency,
                )}/hour`
              }
            />

            <Row
              label="Amount"
              value={formatMoney(
                careSession
                  .overtimeCharge
                  .amountDue,
                careSession
                  .overtimeCharge
                  .currency,
              )}
            />

            {careSession
              .overtimeCharge
              .status ===
            'PAYMENT_REQUIRED' ? (
              <>
                <Text
                  style={
                    styles.overtimePaymentHint
                  }
                >
                  Pay CareTake for the additional billable care time.
                </Text>

                <Pressable
                  disabled={
                    busy
                  }
                  accessibilityRole="button"
                  onPress={() =>
                    void payOvertime()
                  }
                  style={[
                    styles.payOvertimeButton,

                    busy &&
                      styles.payOvertimeButtonDisabled,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator
                      color={
                        theme.colors.surface
                      }
                    />
                  ) : (
                    <Text
                      style={
                        styles.payOvertimeText
                      }
                    >
                      Pay overtime
                    </Text>
                  )}
                </Pressable>
              </>
            ) : careSession
                .overtimeCharge
                .status ===
              'PENDING_PAYMENT' ? (
              <View
                style={
                  styles.paymentPendingNotice
                }
              >
                <Text
                  style={
                    styles.paymentPendingTitle
                  }
                >
                  Payment verification in progress
                </Text>

                <Text
                  style={
                    styles.paymentPendingBody
                  }
                >
                  CareTake will update this session after Flutterwave confirms the payment.
                </Text>
              </View>
            ) : careSession
                .overtimeCharge
                .status ===
              'PAID' ? (
              <View
                style={
                  styles.paymentPaidNotice
                }
              >
                <Text
                  style={
                    styles.paymentPaidTitle
                  }
                >
                  Overtime paid
                </Text>

                <Text
                  style={
                    styles.paymentPaidBody
                  }
                >
                  CareTake has received the additional care payment.
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <Pressable
          onPress={() =>
            router.push({
              pathname:
                '/(client)/contracts/[contractId]' as any,
              params: {
                contractId:
                  contract.id,
                from:
                  'session',
                sessionId:
                  careSession.id,
                sessionFrom:
                  navigationFrom ||
                  'activity',
              },
            } as any)
          }
          style={
            styles.viewContractButton
          }
        >
          <Text
            style={
              styles.viewContractText
            }
          >
            View contract
          </Text>
        </Pressable>
      </ScrollView>

      <ContractScheduleSheet
        visible={
          schedulerOpen
        }
        mode="SINGLE"
        title="Change care session"
        initialDate={kampalaDateKey(
          careSession.scheduledStartAt,
        )}
        originalDate={kampalaDateKey(
          careSession.scheduledStartAt,
        )}
        initialTime={kampalaTimeKey(
          careSession.scheduledStartAt,
        )}
        minimumDate={kampalaDateKey(
          contract.startDate,
        )}
        maximumDate={kampalaDateKey(
          contract.endDate,
        )}
        occupiedDates={
          occupiedDates
        }
        selectedCount={
          1
        }
        busy={
          busy
        }
        onClose={() =>
          setSchedulerOpen(
            false,
          )
        }
        onApply={value =>
          void applyScheduleChange(
            value,
          )
        }
      />
    </>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const theme =
    useCaretakeTheme();

  const styles =
    createStyles(
      theme,
    );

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

function createStyles(
  theme:
    ReturnType<
      typeof useCaretakeTheme
    >,
) {
  return StyleSheet.create({
    screen: {
      flex: 1,

      backgroundColor:
        theme.colors.background,
    },

    content: {
      padding:
        theme.spacing.lg,

      paddingBottom:
        120,

      gap:
        theme.spacing.md,
    },

    center: {
      flex: 1,

      padding:
        theme.spacing.xl,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.background,
    },

    loadingText: {
      ...theme.typography.body,

      marginTop:
        theme.spacing.sm,

      color:
        theme.colors.textSecondary,
    },

    header: {
      flexDirection:
        'row',

      alignItems:
        'center',

      gap:
        theme.spacing.sm,
    },

    back: {
      width: 42,
      height: 42,

      borderRadius:
        14,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.surface,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    backText: {
      ...theme.typography.titleLarge,

      color:
        theme.colors.text,
    },

    headerCopy: {
      flex: 1,
    },

    eyebrow: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.pageTitle,

      marginTop:
        2,

      color:
        theme.colors.text,
    },

    hero: {
      padding:
        theme.spacing.lg,

      borderRadius:
        theme.radius.xl,

      backgroundColor:
        theme.colors.primarySoft,

      gap:
        8,
    },

    heroTop: {
      flexDirection:
        'row',

      alignItems:
        'flex-start',

      gap:
        theme.spacing.md,
    },

    flex: {
      flex:
        1,
    },

    service: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.text,
    },

    recipient: {
      ...theme.typography.body,

      marginTop:
        3,

      color:
        theme.colors.textSecondary,
    },

    contractCode: {
      ...theme.typography.caption,

      color:
        theme.colors.primary,
    },

    statusPill: {
      paddingHorizontal:
        10,

      paddingVertical:
        6,

      borderRadius:
        theme.radius.pill,

      backgroundColor:
        theme.colors.surface,
    },

    statusText: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    card: {
      padding:
        theme.spacing.lg,

      borderRadius:
        theme.radius.lg,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    sectionTitle: {
      ...theme.typography.sectionTitle,

      marginBottom:
        theme.spacing.md,

      color:
        theme.colors.text,
    },

    row: {
      flexDirection:
        'row',

      gap:
        theme.spacing.md,

      paddingVertical:
        9,

      borderBottomWidth:
        StyleSheet.hairlineWidth,

      borderBottomColor:
        theme.colors.divider,
    },

    rowLabel: {
      ...theme.typography.label,

      width:
        92,

      color:
        theme.colors.textSecondary,
    },

    rowValue: {
      ...theme.typography.body,

      flex:
        1,

      textAlign:
        'right',

      color:
        theme.colors.text,
    },

    label: {
      ...theme.typography.label,

      marginTop:
        theme.spacing.md,

      color:
        theme.colors.text,
    },

    body: {
      ...theme.typography.body,

      marginTop:
        theme.spacing.xs,

      color:
        theme.colors.textSecondary,
    },

    notice: {
      marginTop:
        theme.spacing.md,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.primarySoft,
    },

    noticeTitle: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    noticeBody: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.text,
    },

    acceptedNotice: {
      marginTop:
        theme.spacing.md,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.primarySoft,
    },

    acceptedTitle: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    acceptedBody: {
      ...theme.typography.body,

      marginTop:
        6,

      color:
        theme.colors.text,
    },

    rejectionNotice: {
      marginTop:
        theme.spacing.md,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.surfaceMuted,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    rejectionTitle: {
      ...theme.typography.label,

      color:
        theme.colors.text,
    },

    rejectionBody: {
      ...theme.typography.body,

      marginTop:
        6,

      color:
        theme.colors.textSecondary,
    },

    caretakerMessage: {
      marginTop:
        theme.spacing.md,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.background,
    },

    caretakerMessageLabel: {
      ...theme.typography.label,

      color:
        theme.colors.textSecondary,
    },

    caretakerMessageText: {
      ...theme.typography.body,

      marginTop:
        5,

      color:
        theme.colors.text,
    },

    responseSchedule: {
      marginTop:
        theme.spacing.md,

      paddingTop:
        theme.spacing.md,

      borderTopWidth:
        StyleSheet.hairlineWidth,

      borderTopColor:
        theme.colors.divider,
    },

    responseScheduleLabel: {
      ...theme.typography.label,

      color:
        theme.colors.textSecondary,
    },

    responseScheduleValue: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.text,
    },

    responseMeta: {
      ...theme.typography.caption,

      marginTop:
        theme.spacing.md,

      color:
        theme.colors.textSecondary,
    },

    reliefCard: {
      padding:
        theme.spacing.lg,

      borderRadius:
        theme.radius.lg,

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.surface,
    },

    reliefEyebrow: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    reliefTitle: {
      ...theme.typography.sectionTitle,

      marginTop:
        6,

      color:
        theme.colors.text,
    },

    reliefBody: {
      ...theme.typography.body,

      marginTop:
        7,

      color:
        theme.colors.textSecondary,
    },

    reliefReasonBox: {
      marginTop:
        theme.spacing.md,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.background,
    },

    reliefLabel: {
      ...theme.typography.label,

      color:
        theme.colors.textSecondary,
    },

    reliefReason: {
      ...theme.typography.body,

      marginTop:
        5,

      color:
        theme.colors.text,
    },

    reliefCaretakerBox: {
      marginTop:
        theme.spacing.md,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.primarySoft,
    },

    reliefCaretakerName: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.text,
    },

    reliefCaretakerCode: {
      ...theme.typography.caption,

      marginTop:
        3,

      color:
        theme.colors.primary,
    },

    reliefApproveButton: {
      minHeight:
        50,

      marginTop:
        theme.spacing.lg,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.primary,
    },

    reliefApproveText: {
      ...theme.typography.button,

      color:
        theme.colors.textInverse,
    },

    reliefDisabled: {
      opacity:
        0.55,
    },

    reliefApprovedCard: {
      padding:
        theme.spacing.lg,

      borderRadius:
        theme.radius.lg,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.primarySoft,
    },

    reliefApprovedTitle: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.primary,
    },

    reliefApprovedBody: {
      ...theme.typography.body,

      marginTop:
        6,

      color:
        theme.colors.textSecondary,
    },

    changeButton: {
      marginTop:
        theme.spacing.lg,

      minHeight:
        62,

      paddingHorizontal:
        15,

      borderRadius:
        16,

      flexDirection:
        'row',

      alignItems:
        'center',

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.primarySoft,
    },

    changeButtonCopy: {
      flex:
        1,
    },

    changeTitle: {
      ...theme.typography.button,

      color:
        theme.colors.primary,
    },

    changeBody: {
      ...theme.typography.caption,

      marginTop:
        2,

      color:
        theme.colors.textSecondary,
    },

    changeArrow: {
      fontSize:
        26,

      color:
        theme.colors.primary,
    },

    lockHint: {
      ...theme.typography.caption,

      marginTop:
        theme.spacing.md,

      padding:
        12,

      borderRadius:
        12,

      color:
        theme.colors.textSecondary,

      backgroundColor:
        theme.colors.surfaceMuted,
    },

    overtimeCard: {
      padding:
        theme.spacing.lg,

      borderRadius:
        theme.radius.lg,

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.surface,
    },

    overtimeHeader: {
      flexDirection:
        'row',

      alignItems:
        'flex-start',

      gap:
        theme.spacing.md,
    },

    overtimeDescription: {
      ...theme.typography.body,

      marginTop:
        2,

      color:
        theme.colors.textSecondary,
    },

    overtimeStatusPill: {
      paddingHorizontal:
        10,

      paddingVertical:
        6,

      borderRadius:
        theme.radius.pill,

      backgroundColor:
        theme.colors.primarySoft,
    },

    overtimeStatusText: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    overtimePaidPill: {
      backgroundColor:
        theme.colors.surfaceMuted,
    },

    overtimePaidText: {
      ...theme.typography.label,

      color:
        theme.colors.text,
    },

    overtimePaymentHint: {
      ...theme.typography.body,

      marginTop:
        theme.spacing.lg,

      color:
        theme.colors.textSecondary,
    },

    payOvertimeButton: {
      minHeight:
        52,

      marginTop:
        theme.spacing.md,

      borderRadius:
        theme.radius.lg,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.primary,
    },

    payOvertimeButtonDisabled: {
      opacity:
        0.55,
    },

    payOvertimeText: {
      ...theme.typography.button,

      color:
        theme.colors.surface,
    },

    paymentPendingNotice: {
      marginTop:
        theme.spacing.lg,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.primarySoft,
    },

    paymentPendingTitle: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    paymentPendingBody: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.textSecondary,
    },

    paymentPaidNotice: {
      marginTop:
        theme.spacing.lg,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.surfaceMuted,
    },

    paymentPaidTitle: {
      ...theme.typography.label,

      color:
        theme.colors.text,
    },

    paymentPaidBody: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.textSecondary,
    },

    viewContractButton: {
      minHeight:
        50,

      borderRadius:
        theme.radius.lg,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    viewContractText: {
      ...theme.typography.button,

      color:
        theme.colors.primary,
    },

    errorBox: {
      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.dangerSoft,
    },

    errorText: {
      ...theme.typography.body,

      color:
        theme.colors.danger,
    },

    emptyTitle: {
      ...theme.typography.headline,

      color:
        theme.colors.text,
    },

    emptyBody: {
      ...theme.typography.body,

      marginTop:
        theme.spacing.sm,

      textAlign:
        'center',

      color:
        theme.colors.textSecondary,
    },

    secondaryButton: {
      marginTop:
        theme.spacing.lg,

      paddingHorizontal:
        theme.spacing.lg,

      minHeight:
        46,

      borderRadius:
        theme.radius.md,

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.primarySoft,
    },

    secondaryText: {
      ...theme.typography.button,

      color:
        theme.colors.primary,
    },
  });
}
