import { typography as careTypography } from '@/design/typography';
import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  acceptCaretakerContract,
  acceptContractTimeChange,
  acknowledgeCaretakerContractAmendment,
  declineContractTimeChange,
  declineCaretakerContract,
  getCaretakerContract,
  matchContractRelief,
  requestContractRelief,
} from '@/lib/caretaker-contracts-api';

import type {
  CaretakerContractDetail,
  CaretakerContractSession,
} from '@/lib/caretaker-contracts-api';

import {
  KeepOriginalScheduleSheet,
} from '@/features/contracts/schedule/KeepOriginalScheduleSheet';

import {
  mobileTheme as theme,
} from '@/features/mobile/ui/theme';

type ModalMode =
  | 'DECLINE'
  | 'RELIEF'
  | null;

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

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
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1),
    )
    .join(' ');
}

function formatDate(
  value?: string | null,
) {
  if (!value) {
    return '—';
  }

  try {
    return new Intl.DateTimeFormat(
      'en-UG',
      {
        timeZone:
          'Africa/Kampala',

        day:
          'numeric',

        month:
          'short',

        year:
          'numeric',
      },
    ).format(
      new Date(value),
    );
  } catch {
    return value;
  }
}

function formatDateTime(
  value?: string | null,
) {
  if (!value) {
    return '—';
  }

  try {
    return new Intl.DateTimeFormat(
      'en-UG',
      {
        timeZone:
          'Africa/Kampala',

        weekday:
          'short',

        day:
          'numeric',

        month:
          'short',

        hour:
          'numeric',

        minute:
          '2-digit',
      },
    ).format(
      new Date(value),
    );
  } catch {
    return value;
  }
}

function durationLabel(
  minutes: number,
) {
  const hours =
    Math.floor(
      minutes / 60,
    );

  const remainder =
    minutes % 60;

  if (
    hours > 0 &&
    remainder > 0
  ) {
    return `${hours}h ${remainder}m`;
  }

  if (hours > 0) {
    return `${hours}h`;
  }

  return `${remainder}m`;
}

function scheduleTime(
  value?: string | null,
  minuteValue?: number | null,
) {
  if (value) {
    return value;
  }

  if (
    typeof minuteValue ===
    'number'
  ) {
    const hours =
      Math.floor(
        minuteValue / 60,
      );

    const minutes =
      minuteValue % 60;

    return `${String(
      hours,
    ).padStart(
      2,
      '0',
    )}:${String(
      minutes,
    ).padStart(
      2,
      '0',
    )}`;
  }

  return null;
}

function SessionCard({
  session,
  busy,
  onAcceptTimeChange,
  onDeclineTimeChange,
  onRelief,
  onOpenActiveCare,
}: {
  session:
    CaretakerContractSession;

  busy: boolean;

  onAcceptTimeChange:
    () => void;

  onDeclineTimeChange:
    () => void;

  onRelief:
    () => void;

  onOpenActiveCare:
    () => void;
}) {
  const proposedTime =
    Boolean(
      session.proposedStartAt,
    );

  const reliefInProgress =
    session.status ===
      'RELIEF_REQUESTED' ||
    session.status ===
      'RELIEF_MATCHING';

  return (
    <View
      style={
        styles.sessionCard
      }
    >
      <View
        style={
          styles.sessionHeader
        }
      >
        <View
          style={
            styles.sessionHeaderCopy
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
            {formatDateTime(
              session.scheduledEndAt,
            )}
          </Text>
        </View>

        <View
          style={
            styles.statusBadge
          }
        >
          <Text
            style={
              styles.statusBadgeText
            }
          >
            {humanize(
              session.status,
            )}
          </Text>
        </View>
      </View>

      {proposedTime ? (
        <View
          style={
            styles.noticeBox
          }
        >
          <Text
            style={
              styles.noticeTitle
            }
          >
            Time change requested
          </Text>

          <Text
            style={
              styles.noticeBody
            }
          >
            Proposed:{' '}
            {formatDateTime(
              session.proposedStartAt,
            )}
            {session.proposedEndAt
              ? ` – ${formatDateTime(
                  session.proposedEndAt,
                )}`
              : ''}
          </Text>

          <Pressable
            disabled={busy}
            accessibilityRole="button"
            onPress={
              onAcceptTimeChange
            }
            style={[
              styles.smallPrimary,
              busy &&
                styles.disabled,
            ]}
          >
            <Text
              style={
                styles.smallPrimaryText
              }
            >
              Accept time change
            </Text>
          </Pressable>

          <Pressable
            disabled={busy}
            accessibilityRole="button"
            onPress={
              onDeclineTimeChange
            }
            style={[
              styles.reliefButton,
              busy &&
                styles.disabled,
            ]}
          >
            <Text
              style={
                styles.reliefButtonText
              }
            >
              Keep original schedule
            </Text>
          </Pressable>
        </View>
      ) : null}

      {reliefInProgress ? (
        <View
          style={
            styles.reliefNotice
          }
        >
          <Text
            style={
              styles.reliefNoticeTitle
            }
          >
            Relief requested
          </Text>

          <Text
            style={
              styles.reliefNoticeBody
            }
          >
            Caretake is arranging
            cover for this care date.
            Your current reservation
            remains in place until a
            replacement is approved.
          </Text>
        </View>
      ) : null}

      {session.actions
        ?.canOpenActiveCare ? (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          onPress={
            onOpenActiveCare
          }
          style={[
            styles.sessionPrimary,
            busy &&
              styles.disabled,
          ]}
        >
          <Text
            style={
              styles.sessionPrimaryText
            }
          >
            Open Active Care
          </Text>
        </Pressable>
      ) : null}

      {session.actions
        ?.canRequestRelief ? (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          onPress={onRelief}
          style={[
            styles.reliefButton,
            busy &&
              styles.disabled,
          ]}
        >
          <Text
            style={
              styles.reliefButtonText
            }
          >
            Request Relief
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function CaretakerContractDetailScreen() {
  const params =
    useLocalSearchParams<{
      contractId?: string;
    }>();

  const contractId =
    typeof params.contractId ===
    'string'
      ? params.contractId
      : '';

  const [
    contract,
    setContract,
  ] = useState<
    CaretakerContractDetail | null
  >(null);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    amendmentBusy,
    setAmendmentBusy,
  ] =
    useState('');

  const [
    busy,
    setBusy,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState('');

  const [
    modalMode,
    setModalMode,
  ] = useState<ModalMode>(
    null,
  );

  const [
    reason,
    setReason,
  ] = useState('');

  const [
    declineSessionId,
    setDeclineSessionId,
  ] =
    useState<
      string | null
    >(null);

  const [
    reliefSessionId,
    setReliefSessionId,
  ] = useState<
    string | null
  >(null);

  const load =
    useCallback(
      async (
        refresh = false,
      ) => {
        if (!contractId) {
          setError(
            'A valid contract ID is required.',
          );

          setLoading(false);

          return;
        }

        if (refresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setError('');

        try {
          const result =
            await getCaretakerContract(
              contractId,
            );

          setContract(result);
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'We could not load this care contract.',
          );
        } finally {
          setLoading(false);
          setRefreshing(false);
        }
      },
      [contractId],
    );

  useFocusEffect(
    useCallback(() => {
      void load();

      return undefined;
    }, [load]),
  );

  const upcomingSessions =
    useMemo(() => {
      if (!contract) {
        return [];
      }

      return [
        ...contract.sessions,
      ].sort(
        (a, b) =>
          new Date(
            a.scheduledStartAt,
          ).getTime() -
          new Date(
            b.scheduledStartAt,
          ).getTime(),
      );
    }, [contract]);

  async function acceptContract() {
    if (
      !contract ||
      busy
    ) {
      return;
    }

    const message =
      'Accepting confirms you as the primary caretaker for this recurring care schedule.';

    const browserConfirm = (
      globalThis as {
        confirm?: (
          message: string,
        ) => boolean;
      }
    ).confirm;

    if (
      typeof browserConfirm ===
      'function'
    ) {
      const confirmed =
        browserConfirm(
          `Accept care contract?\n\n${message}`,
        );

      if (confirmed) {
        void performAccept();
      }

      return;
    }

    Alert.alert(
      'Accept care contract?',
      message,
      [
        {
          text: 'Not yet',
          style: 'cancel',
        },
        {
          text: 'Accept',
          onPress: () => {
            void performAccept();
          },
        },
      ],
      {
        cancelable: true,
      },
    );
  }

  async function performAccept() {
    if (
      !contract ||
      busy
    ) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      await acceptCaretakerContract(
        contract.id,
      );

      await load();

      Alert.alert(
        'Contract accepted',
        'This recurring care contract is now active.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The contract could not be accepted.',
      );
    } finally {
      setBusy(false);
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
      await acknowledgeCaretakerContractAmendment(
        amendmentId,
      );

      await load();

      Alert.alert(
        'Contract change acknowledged',
        'Caretake can review this change once the client and caretaker have both acknowledged it.',
      );
    } catch (
      err: unknown
    ) {
      setError(
        err instanceof Error
          ? err.message
          : 'We could not acknowledge this contract change.',
      );
    } finally {
      setAmendmentBusy(
        '',
      );
    }
  }

  function openDecline() {
    setReason('');
    setReliefSessionId(
      null,
    );
    setModalMode(
      'DECLINE',
    );
  }

  function openRelief(
    sessionId: string,
  ) {
    setReason('');
    setReliefSessionId(
      sessionId,
    );
    setModalMode(
      'RELIEF',
    );
  }

  function closeModal() {
    if (busy) {
      return;
    }

    setModalMode(null);
    setReason('');
    setReliefSessionId(
      null,
    );
  }

  async function submitReasonAction() {
    const cleanReason =
      reason.trim();

    if (
      cleanReason.length <
      3
    ) {
      Alert.alert(
        'Reason required',
        'Enter a short reason before continuing.',
      );

      return;
    }

    if (
      !contract ||
      busy
    ) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      if (
        modalMode ===
        'DECLINE'
      ) {
        await declineCaretakerContract(
          contract.id,
          cleanReason,
        );

        setModalMode(null);
        setReason('');

        /*
         * This caretaker is no longer assigned to the
         * contract after declining, so its detail endpoint
         * will no longer be available to this account.
         */
        router.replace(
          '/(caretaker)/care-contracts' as any,
        );

        return;
      }

      if (
        modalMode ===
          'RELIEF' &&
        reliefSessionId
      ) {
        await requestContractRelief(
          contract.id,
          reliefSessionId,
          cleanReason,
        );

        /*
         * Start the existing automatic relief search
         * immediately after the request is persisted.
         */
        await matchContractRelief(
          contract.id,
          reliefSessionId,
        );

        setModalMode(null);
        setReason('');
        setReliefSessionId(
          null,
        );

        await load();

        Alert.alert(
          'Relief requested',
          'Caretake is arranging a replacement for this care date.',
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The request could not be completed.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function acceptTimeChange(
    sessionId: string,
  ) {
    if (
      !contract ||
      busy
    ) {
      return;
    }

    setBusy(true);
    setError('');

    try {
      await acceptContractTimeChange(
        contract.id,
        sessionId,
      );

      await load();

      Alert.alert(
        'Time updated',
        'The requested care time has been accepted.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The time change could not be accepted.',
      );
    } finally {
      setBusy(false);
    }
  }

  function declineTimeChange(
    sessionId: string,
  ) {
    if (busy) {
      return;
    }

    setDeclineSessionId(
      sessionId,
    );
  }

  async function submitTimeChangeDecline(
    reason: string,
  ) {
    if (
      !contract ||
      !declineSessionId ||
      busy
    ) {
      return;
    }

    setBusy(
      true,
    );

    setError(
      '',
    );

    try {
      await declineContractTimeChange(
        contract.id,
        declineSessionId,
        reason,
      );

      setDeclineSessionId(
        null,
      );

      await load();

      Alert.alert(
        'Original schedule kept',
        'Your message was sent to the client.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The schedule response could not be sent.',
      );
    } finally {
      setBusy(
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
          size="large"
          color={
            theme.colors.primary
          }
        />

        <Text
          style={
            styles.loadingText
          }
        >
          Loading contract...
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
            styles.emptyTitle
          }
        >
          Contract unavailable
        </Text>

        <Text
          style={
            styles.emptyBody
          }
        >
          {error ||
            'This care contract is no longer available to your account.'}
        </Text>

        <Pressable
          onPress={() =>
            router.replace(
              '/(caretaker)/care-contracts' as any,
            )
          }
          style={
            styles.primaryButton
          }
        >
          <Text
            style={
              styles.primaryButtonText
            }
          >
            Back to Contracts
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={
          styles.content
        }
        showsVerticalScrollIndicator={
          false
        }
        refreshControl={
          <RefreshControl
            refreshing={
              refreshing
            }
            onRefresh={() =>
              void load(true)
            }
          />
        }
      >
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            safeBack('/(caretaker)/caretake')
          }
          style={
            styles.backButton
          }
        >
          <Text
            style={
              styles.backButtonText
            }
          >
            ‹ Back
          </Text>
        </Pressable>

        <Text
          style={
            styles.eyebrow
          }
        >
          CARE CONTRACT
        </Text>

        <Text
          style={styles.title}
        >
          {contract.recipientName}
        </Text>

        <Text
          style={styles.code}
        >
          {contract.publicCode}
        </Text>

        <View
          style={
            styles.statusRow
          }
        >
          <View
            style={
              styles.contractStatusBadge
            }
          >
            <Text
              style={
                styles.contractStatusText
              }
            >
              {humanize(
                contract.status,
              )}
            </Text>
          </View>
        </View>

        {error ? (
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
        ) : null}

        {contract.bucket ===
          'NEEDS_RESPONSE' ? (
          <View
            style={
              styles.responseCard
            }
          >
            <Text
              style={
                styles.responseTitle
              }
            >
              Your response is needed
            </Text>

            <Text
              style={
                styles.responseBody
              }
            >
              Review the schedule,
              location, activities and
              contract amount before
              accepting.
            </Text>

            {contract.actions
              ?.canAccept ? (
              <Pressable
                disabled={busy}
                onPress={() =>
                  void acceptContract()
                }
                style={[
                  styles.acceptButton,
                  busy &&
                    styles.disabled,
                ]}
              >
                <Text
                  style={
                    styles.acceptButtonText
                  }
                >
                  {busy
                    ? 'Please wait...'
                    : 'Accept Contract'}
                </Text>
              </Pressable>
            ) : null}

            {contract.actions
              ?.canDecline ? (
              <Pressable
                disabled={busy}
                onPress={
                  openDecline
                }
                style={[
                  styles.declineButton,
                  busy &&
                    styles.disabled,
                ]}
              >
                <Text
                  style={
                    styles.declineButtonText
                  }
                >
                  Decline
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <Text
          style={
            styles.sectionTitle
          }
        >
          Care details
        </Text>

        <View
          style={
            styles.card
          }
        >
          <DetailRow
            label="Service"
            value={humanize(
              contract.serviceType,
            )}
          />

          <DetailRow
            label="Frequency"
            value={humanize(
              contract.frequency,
            )}
          />

          <DetailRow
            label="Duration"
            value={humanize(
              contract.duration,
            )}
          />

          <DetailRow
            label="Per day"
            value={durationLabel(
              contract.dailyDurationMinutes,
            )}
          />

          <DetailRow
            label="Starts"
            value={formatDate(
              contract.startDate,
            )}
          />

          <DetailRow
            label="Ends"
            value={formatDate(
              contract.endDate,
            )}
            last
          />
        </View>

        <Text
          style={
            styles.sectionTitle
          }
        >
          Weekly schedule
        </Text>

        <View
          style={
            styles.card
          }
        >
          {contract.scheduleDays
            .length === 0 ? (
            <Text
              style={
                styles.muted
              }
            >
              No schedule is available.
            </Text>
          ) : (
            contract.scheduleDays.map(
              (day, index) => {
                const start =
                  scheduleTime(
                    day.startTime,
                    day.startMinute,
                  );

                const end =
                  scheduleTime(
                    day.endTime,
                    day.endMinute,
                  );

                return (
                  <View
                    key={
                      day.id ??
                      `${day.dayOfWeek}-${index}`
                    }
                    style={[
                      styles.scheduleRow,

                      index ===
                        contract
                          .scheduleDays
                          .length -
                          1 &&
                        styles.noBorder,
                    ]}
                  >
                    <Text
                      style={
                        styles.scheduleDay
                      }
                    >
                      {DAY_NAMES[
                        day.dayOfWeek
                      ] ??
                        `Day ${day.dayOfWeek}`}
                    </Text>

                    <Text
                      style={
                        styles.scheduleTime
                      }
                    >
                      {start &&
                      end
                        ? `${start} – ${end}`
                        : durationLabel(
                            contract.dailyDurationMinutes,
                          )}
                    </Text>
                  </View>
                );
              },
            )
          )}
        </View>

        <Text
          style={
            styles.sectionTitle
          }
        >
          Care location
        </Text>

        <View
          style={
            styles.card
          }
        >
          <Text
            style={
              styles.cardTitle
            }
          >
            {contract
              .serviceLocation
              ?.label ||
              'Care location'}
          </Text>

          <Text
            style={
              styles.locationText
            }
          >
            {contract
              .serviceLocation
              ?.addressLine1 ||
              contract
                .serviceLocation
                ?.address ||
              'The care address will be available with the contract.'}
          </Text>

          {contract
            .serviceLocation
            ?.district ? (
            <Text
              style={
                styles.locationMeta
              }
            >
              {
                contract
                  .serviceLocation
                  .district
              }
            </Text>
          ) : null}
        </View>

        <Text
          style={
            styles.sectionTitle
          }
        >
          Activities
        </Text>

        <View
          style={
            styles.card
          }
        >
          {contract.activityNames
            .length === 0 ? (
            <Text
              style={
                styles.muted
              }
            >
              No specific activities
              were listed.
            </Text>
          ) : (
            contract.activityNames.map(
              (
                activity,
                index,
              ) => (
                <View
                  key={`${activity}-${index}`}
                  style={
                    styles.activityRow
                  }
                >
                  <View
                    style={
                      styles.activityDot
                    }
                  />

                  <Text
                    style={
                      styles.activityText
                    }
                  >
                    {activity}
                  </Text>
                </View>
              ),
            )
          )}

          {contract.specialInstructions ? (
            <View
              style={
                styles.instructions
              }
            >
              <Text
                style={
                  styles.instructionsTitle
                }
              >
                Special instructions
              </Text>

              <Text
                style={
                  styles.instructionsBody
                }
              >
                {
                  contract.specialInstructions
                }
              </Text>
            </View>
          ) : null}
        </View>

        <Text
          style={
            styles.sectionTitle
          }
        >
          Contract amount
        </Text>

        <View
          style={
            styles.amountCard
          }
        >
          <Text
            style={
              styles.amountLabel
            }
          >
            Contract care amount
          </Text>

          <Text
            style={
              styles.amount
            }
          >
            {contract
              .pricingSnapshot
              ?.currency ??
              'UGX'}{' '}
            {Number(
              contract
                .pricingSnapshot
                ?.finalAmount ??
                0,
            ).toLocaleString(
              'en-UG',
            )}
          </Text>

          <Text
            style={
              styles.amountNote
            }
          >
            This is the protected
            pricing snapshot for this
            contract.
          </Text>
        </View>

        {!!contract.amendments?.length ? (
          <>
            <Text
              style={
                styles.sectionTitle
              }
            >
              Contract changes
            </Text>

            {contract.amendments.map(
              amendment => {
                const pending =
                  amendment.status ===
                  'PENDING';

                const acknowledged =
                  Boolean(
                    amendment.caretakerAcknowledgedAt,
                  );

                return (
                  <View
                    key={
                      amendment.id
                    }
                    style={
                      styles.card
                    }
                  >
                    <Text
                      style={
                        styles.cardTitle
                      }
                    >
                      {humanize(
                        amendment.type,
                      )}
                    </Text>

                    <Text
                      style={
                        styles.muted
                      }
                    >
                      {humanize(
                        amendment.status,
                      )}
                      {' · '}
                      {formatDate(
                        amendment.createdAt,
                      )}
                    </Text>

                    {amendment.reason ? (
                      <Text
                        style={
                          styles.muted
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
                          styles.primaryButton,
                          amendmentBusy ===
                            amendment.id &&
                            styles.disabled,
                        ]}
                      >
                        <Text
                          style={
                            styles.primaryButtonText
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
                          styles.muted
                        }
                      >
                        You acknowledged this change.
                        Waiting for the client
                        and Caretake review.
                      </Text>
                    ) : null}

                    {amendment.status ===
                      'REJECTED' &&
                    amendment.rejectionReason ? (
                      <Text
                        style={
                          styles.muted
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
          </>
        ) : null}

        {contract.bucket ===
        'ACTIVE' ? (
          <>
            <Text
              style={
                styles.sectionTitle
              }
            >
              Care dates
            </Text>

            {upcomingSessions.length ===
            0 ? (
              <View
                style={
                  styles.card
                }
              >
                <Text
                  style={
                    styles.muted
                  }
                >
                  Care dates are being
                  prepared for this
                  contract.
                </Text>
              </View>
            ) : (
              upcomingSessions.map(
                (session) => (
                  <SessionCard
                    key={
                      session.id
                    }
                    session={
                      session
                    }
                    busy={busy}
                    onAcceptTimeChange={() =>
                      void acceptTimeChange(
                        session.id,
                      )
                    }
                    onDeclineTimeChange={() =>
                      void declineTimeChange(
                        session.id,
                      )
                    }
                    onRelief={() =>
                      openRelief(
                        session.id,
                      )
                    }
                    onOpenActiveCare={() =>
                      router.push(
                        '/(caretaker)/active' as any,
                      )
                    }
                  />
                ),
              )
            )}
          </>
        ) : null}

        {contract.bucket ===
        'PAST' ? (
          <View
            style={
              styles.pastCard
            }
          >
            <Text
              style={
                styles.pastTitle
              }
            >
              Previous contract
            </Text>

            <Text
              style={
                styles.pastBody
              }
            >
              This contract is no
              longer active. Its
              details are available
              for reference.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={
          modalMode !== null
        }
        transparent
        animationType="fade"
        onRequestClose={
          closeModal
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
              {modalMode ===
              'DECLINE'
                ? 'Decline Contract'
                : 'Request Relief'}
            </Text>

            <Text
              style={
                styles.modalBody
              }
            >
              {modalMode ===
              'DECLINE'
                ? 'Tell Caretake why you cannot take this recurring contract. The client contract will remain active for matching with another caretaker.'
                : 'Tell Caretake why you need cover for this care date. Your reservation remains in place until replacement care is approved.'}
            </Text>

            <TextInput
              value={reason}
              onChangeText={
                setReason
              }
              editable={!busy}
              multiline
              maxLength={500}
              placeholder={
                modalMode ===
                'DECLINE'
                  ? 'Reason for declining'
                  : 'Reason for requesting relief'
              }
              placeholderTextColor={
                theme.colors
                  .textSecondary
              }
              style={
                styles.reasonInput
              }
            />

            <Pressable
              disabled={busy}
              onPress={() =>
                void submitReasonAction()
              }
              style={[
                modalMode ===
                'DECLINE'
                  ? styles.modalDanger
                  : styles.modalPrimary,

                busy &&
                  styles.disabled,
              ]}
            >
              <Text
                style={
                  styles.modalActionText
                }
              >
                {busy
                  ? 'Please wait...'
                  : modalMode ===
                      'DECLINE'
                    ? 'Confirm Decline'
                    : 'Request Relief'}
              </Text>
            </Pressable>

            <Pressable
              disabled={busy}
              onPress={
                closeModal
              }
              style={
                styles.modalCancel
              }
            >
              <Text
                style={
                  styles.modalCancelText
                }
              >
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <KeepOriginalScheduleSheet
        visible={
          Boolean(
            declineSessionId,
          )
        }
        busy={
          busy
        }
        onClose={() =>
          setDeclineSessionId(
            null,
          )
        }
        onSubmit={reason =>
          void submitTimeChangeDecline(
            reason,
          )
        }
      />
    </>
  );
}

function DetailRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View
      style={[
        styles.detailRow,
        last &&
          styles.noBorder,
      ]}
    >
      <Text
        style={
          styles.detailLabel
        }
      >
        {label}
      </Text>

      <Text
        style={
          styles.detailValue
        }
      >
        {value}
      </Text>
    </View>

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
      padding: 20,
      paddingBottom: 120,
    },

    center: {
      flex: 1,
      padding: 24,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.background,
    },

    loadingText: {
      marginTop: 12,
      color:
        theme.colors
          .textSecondary,
    },

    backButton: {
      alignSelf:
        'flex-start',
      minHeight: 38,
      paddingHorizontal: 12,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors
          .primarySoft,
      marginBottom: 20,
    },

    backButtonText: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    eyebrow: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    title: {
    ...careTypography.headline,
      marginTop: 6,
      color:
        theme.colors.text,
    },

    code: {
    ...careTypography.label,
      marginTop: 4,
      color:
        theme.colors
          .textSecondary,
    },

    statusRow: {
      flexDirection: 'row',
      marginTop: 12,
    },

    contractStatusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    contractStatusText: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    errorBox: {
      marginTop: 16,
      padding: 14,
      borderRadius: 15,
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
      backgroundColor:
        theme.colors
          .dangerSoft,
    },

    errorText: {
    ...careTypography.body,
      color:
        theme.colors.danger,
    },

    responseCard: {
      marginTop: 20,
      padding: 18,
      borderRadius: 20,
      borderWidth: 1,
      borderColor:
        theme.colors.primary,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    responseTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    responseBody: {
    ...careTypography.body,
      marginTop: 7,
      color:
        theme.colors
          .textSecondary,
    },

    acceptButton: {
      marginTop: 17,
      minHeight: 52,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    acceptButtonText: {
    ...careTypography.button,
      color: '#FFFFFF',
    },

    declineButton: {
      marginTop: 10,
      minHeight: 48,
      borderRadius: 15,
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    declineButtonText: {
    ...careTypography.button,
      color:
        theme.colors.danger,
    },

    sectionTitle: {
    ...careTypography.headline,
      marginTop: 25,
      marginBottom: 10,
      color:
        theme.colors.text,
    },

    card: {
      padding: 17,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    cardTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    detailRow: {
      minHeight: 46,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor:
        theme.colors.border,
    },

    detailLabel: {
    ...careTypography.label,
      width: 100,
      color:
        theme.colors
          .textSecondary,
    },

    detailValue: {
    ...careTypography.body,
      flex: 1,
      color:
        theme.colors.text,
      textAlign: 'right',
    },

    noBorder: {
      borderBottomWidth: 0,
    },

    scheduleRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor:
        theme.colors.border,
    },

    scheduleDay: {
    ...careTypography.body,
      flex: 1,
      color:
        theme.colors.text,
    },

    scheduleTime: {
    ...careTypography.caption,
      color:
        theme.colors
          .textSecondary,
    },

    locationText: {
    ...careTypography.body,
      marginTop: 7,
      color:
        theme.colors
          .textSecondary,
    },

    locationMeta: {
    ...careTypography.caption,
      marginTop: 4,
      color:
        theme.colors
          .textSecondary,
    },

    activityRow: {
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
    },

    activityDot: {
      width: 7,
      height: 7,
      marginRight: 10,
      borderRadius: 4,
      backgroundColor:
        theme.colors.primary,
    },

    activityText: {
    ...careTypography.body,
      flex: 1,
      color:
        theme.colors.text,
    },

    instructions: {
      marginTop: 12,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor:
        theme.colors.border,
    },

    instructionsTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    instructionsBody: {
    ...careTypography.body,
      marginTop: 5,
      color:
        theme.colors
          .textSecondary,
    },

    muted: {
    ...careTypography.body,
      color:
        theme.colors
          .textSecondary,
    },

    amountCard: {
      padding: 18,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.primary,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    amountLabel: {
    ...careTypography.headline,
      color:
        theme.colors
          .textSecondary,
    },

    amount: {
    ...careTypography.headline,
      marginTop: 5,
      color:
        theme.colors.text,
    },

    amountNote: {
    ...careTypography.headline,
      marginTop: 7,
      color:
        theme.colors
          .textSecondary,
    },

    sessionCard: {
      marginBottom: 12,
      padding: 16,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    sessionHeader: {
      flexDirection: 'row',
      alignItems:
        'flex-start',
    },

    sessionHeaderCopy: {
      flex: 1,
    },

    sessionDate: {
    ...careTypography.caption,
      color:
        theme.colors.text,
    },

    sessionEnd: {
    ...careTypography.body,
      marginTop: 4,
      color:
        theme.colors
          .textSecondary,
    },

    statusBadge: {
      marginLeft: 10,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    statusBadgeText: {
    ...careTypography.label,
      color:
        theme.colors.primary,
    },

    noticeBox: {
      marginTop: 13,
      padding: 13,
      borderRadius: 14,
      backgroundColor:
        theme.colors
          .primarySoft,
    },

    noticeTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    noticeBody: {
    ...careTypography.body,
      marginTop: 4,
      color:
        theme.colors
          .textSecondary,
    },

    smallPrimary: {
      marginTop: 10,
      minHeight: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    smallPrimaryText: {
    ...careTypography.button,
      color: '#FFFFFF',
    },

    reliefNotice: {
      marginTop: 13,
      padding: 13,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.warning,
    },

    reliefNoticeTitle: {
    ...careTypography.headline,
      color:
        theme.colors.warning,
    },

    reliefNoticeBody: {
    ...careTypography.body,
      marginTop: 5,
      color:
        theme.colors
          .textSecondary,
    },

    sessionPrimary: {
      marginTop: 13,
      minHeight: 46,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    sessionPrimaryText: {
    ...careTypography.button,
      color: '#FFFFFF',
    },

    reliefButton: {
      marginTop: 10,
      minHeight: 44,
      borderRadius: 13,
      borderWidth: 1,
      borderColor:
        theme.colors.primary,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    reliefButtonText: {
    ...careTypography.button,
      color:
        theme.colors.primary,
    },

    pastCard: {
      marginTop: 24,
      padding: 17,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    pastTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    pastBody: {
    ...careTypography.body,
      marginTop: 6,
      color:
        theme.colors
          .textSecondary,
    },

    modalBackdrop: {
      flex: 1,
      padding: 20,
      justifyContent:
        'center',
      backgroundColor:
        'rgba(21,21,33,0.35)',
    },

    modalCard: {
      padding: 19,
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
      marginTop: 8,
      color:
        theme.colors
          .textSecondary,
    },

    reasonInput: {
      minHeight: 110,
      marginTop: 15,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      color:
        theme.colors.text,
      backgroundColor:
        theme.colors.background,
      textAlignVertical:
        'top',
    },

    modalPrimary: {
      minHeight: 50,
      marginTop: 14,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    modalDanger: {
      minHeight: 50,
      marginTop: 14,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.danger,
    },

    modalActionText: {
    ...careTypography.button,
      color: '#FFFFFF',
    },

    modalCancel: {
      minHeight: 48,
      marginTop: 9,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    modalCancelText: {
    ...careTypography.body,
      color:
        theme.colors.text,
    },

    disabled: {
      opacity: 0.45,
    },

    emptyTitle: {
    ...careTypography.headline,
      color:
        theme.colors.text,
    },

    emptyBody: {
    ...careTypography.body,
      marginTop: 8,
      maxWidth: 320,
      color:
        theme.colors
          .textSecondary,
      textAlign: 'center',
    },

    primaryButton: {
      minHeight: 50,
      marginTop: 18,
      paddingHorizontal: 22,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    primaryButtonText: {
    ...careTypography.button,
      color: '#FFFFFF',
    },
  });