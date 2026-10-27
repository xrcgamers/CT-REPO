import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Pressable,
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
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  cancelClientContractSessions,
  getClientContract,
  requestClientContractTimeChanges,
} from '@/lib/contracts-api';

import type {
  ClientContractDetail,
  ClientContractSession,
} from '@/lib/contracts-api';

import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  ContractScheduleSheet,
} from '@/features/contracts/schedule/ContractScheduleSheet';

import {
  createUgandaInstant,
  kampalaDateKey,
  kampalaTimeKey,
} from '@/features/contracts/schedule/calendar-utils';

function formatDateTime(
  value: string,
) {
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

      year:
        'numeric',

      hour:
        'numeric',

      minute:
        '2-digit',
    },
  ).format(
    new Date(value),
  );
}

function editable(
  session:
    ClientContractSession,
) {
  return (
    ![
      'CANCELLED_BY_CLIENT',
      'SERVICE_FAILURE',
      'COMPLETED',
      'RELIEF_REQUESTED',
      'RELIEF_MATCHING',
      'TIME_CHANGE_REQUESTED',
    ].includes(
      session.status,
    ) &&
    !session.booking
  );
}

export default function ManageContractScheduleScreen() {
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
    }>();

  const contractId =
    useMemo(
      () => {
        const raw =
          Array.isArray(
            params.contractId,
          )
            ? params
                .contractId[0]
            : params
                .contractId;

        return (
          raw?.trim() ??
          ''
        );
      },
      [
        params.contractId,
      ],
    );

  const [
    contract,
    setContract,
  ] =
    useState<
      ClientContractDetail | null
    >(null);

  const [
    selectedIds,
    setSelectedIds,
  ] =
    useState<
      string[]
    >([]);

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

  const [
    cancellationReason,
    setCancellationReason,
  ] =
    useState('');

  const load =
    useCallback(
      async () => {
        if (
          !contractId
        ) {
          setError(
            'Invalid contract.',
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

          setContract(
            response.data,
          );
        } catch (err) {
          setError(
            getUserErrorMessage(
              err,
              'We could not load this contract schedule.',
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

  const sessions =
    useMemo(
      () =>
        contract
          ? [
              ...contract.sessions,
            ].sort(
              (
                a,
                b,
              ) =>
                new Date(
                  a.scheduledStartAt,
                ).getTime() -
                new Date(
                  b.scheduledStartAt,
                ).getTime(),
            )
          : [],
      [
        contract,
      ],
    );

  const selected =
    sessions.filter(
      session =>
        selectedIds.includes(
          session.id,
        ),
    );

  function toggle(
    session:
      ClientContractSession,
  ) {
    if (
      !editable(
        session,
      )
    ) {
      return;
    }

    setSelectedIds(
      current =>
        current.includes(
          session.id,
        )
          ? current.filter(
              id =>
                id !==
                session.id,
            )
          : [
              ...current,
              session.id,
            ],
    );
  }

  function selectSameWeekday(
    source:
      ClientContractSession,
  ) {
    const weekday =
      new Intl.DateTimeFormat(
        'en-US',
        {
          timeZone:
            'Africa/Kampala',

          weekday:
            'long',
        },
      ).format(
        new Date(
          source.scheduledStartAt,
        ),
      );

    const now =
      Date.now();

    setSelectedIds(
      sessions
        .filter(
          item =>
            editable(
              item,
            ) &&
            new Date(
              item.scheduledStartAt,
            ).getTime() >=
              now &&
            new Intl.DateTimeFormat(
              'en-US',
              {
                timeZone:
                  'Africa/Kampala',

                weekday:
                  'long',
              },
            ).format(
              new Date(
                item.scheduledStartAt,
              ),
            ) ===
              weekday,
        )
        .map(
          item =>
            item.id,
        ),
    );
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
      !selected.length
    ) {
      return;
    }

    setBusy(
      true,
    );

    setError('');

    try {
      const changes =
        selected.map(
          session => {
            const date =
              selected.length ===
              1
                ? value.date
                : kampalaDateKey(
                    session.scheduledStartAt,
                  );

            return {
              contractSessionId:
                session.id,

              requestedStartAt:
                createUgandaInstant(
                  date,
                  value.time,
                ).toISOString(),
            };
          },
        );

      await requestClientContractTimeChanges(
        contract.id,
        changes,
      );

      setSchedulerOpen(
        false,
      );

      setSelectedIds(
        [],
      );

      await load();

      Alert.alert(
        'Schedule change requested',
        selected.length ===
          1
          ? 'The proposed date and time has been sent to the caretaker.'
          : `${selected.length} care-session changes were sent to the caretaker.`,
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

  async function removeSelected() {
    if (
      !contract ||
      !selected.length
    ) {
      return;
    }

    const reason =
      cancellationReason.trim();

    if (
      reason.length <
      3
    ) {
      Alert.alert(
        'Reason required',
        'Enter a reason for removing the selected care sessions.',
      );

      return;
    }

    const locked =
      selected.some(
        session =>
          session.canClientCancel !==
          true,
      );

    if (locked) {
      Alert.alert(
        'Some sessions are locked',
        'Every selected session must still be outside the cancellation cutoff.',
      );

      return;
    }

    setBusy(
      true,
    );

    setError('');

    try {
      await cancelClientContractSessions(
        contract.id,
        selected.map(
          item =>
            item.id,
        ),
        reason,
      );

      setSelectedIds(
        [],
      );

      setCancellationReason(
        '',
      );

      await load();

      Alert.alert(
        'Sessions removed',
        'The selected care dates were removed without cancelling the recurring contract.',
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'The selected sessions could not be removed.',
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
      </View>
    );
  }

  const firstSelected =
    selected[0];

  const occupiedDates =
    sessions
      .filter(
        session =>
          session.id !==
          firstSelected?.id,
      )
      .map(
        session =>
          kampalaDateKey(
            session.scheduledStartAt,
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
            onPress={() =>
              router.replace({
                pathname:
                  '/(client)/contracts/[contractId]' as any,
                params: {
                  contractId,
                },
              } as any)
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
              styles.flex
            }
          >
            <Text
              style={
                styles.eyebrow
              }
            >
              CONTRACT SCHEDULE
            </Text>

            <Text
              style={
                styles.title
              }
            >
              Manage care dates
            </Text>

            <Text
              style={
                styles.subtitle
              }
            >
              Select one session or several sessions to make schedule changes.
            </Text>
          </View>
        </View>

        {!!error && (
          <View
            style={
              styles.error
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
            styles.summary
          }
        >
          <Text
            style={
              styles.summaryNumber
            }
          >
            {
              selectedIds.length
            }
          </Text>

          <View
            style={
              styles.flex
            }
          >
            <Text
              style={
                styles.summaryTitle
              }
            >
              selected
            </Text>

            <Text
              style={
                styles.summaryBody
              }
            >
              Tap sessions below to build your selection.
            </Text>
          </View>

          {!!selectedIds.length && (
            <Pressable
              onPress={() =>
                setSelectedIds(
                  [],
                )
              }
            >
              <Text
                style={
                  styles.clear
                }
              >
                Clear
              </Text>
            </Pressable>
          )}
        </View>

        {sessions.map(
          session => {
            const selectedNow =
              selectedIds.includes(
                session.id,
              );

            const canEdit =
              editable(
                session,
              );

            return (
              <View
                key={
                  session.id
                }
                style={[
                  styles.sessionCard,

                  selectedNow &&
                    styles.sessionCardSelected,

                  !canEdit &&
                    styles.sessionCardDisabled,
                ]}
              >
                <Pressable
                  disabled={
                    !canEdit ||
                    busy
                  }
                  onPress={() =>
                    toggle(
                      session,
                    )
                  }
                  style={
                    styles.sessionMain
                  }
                >
                  <View
                    style={[
                      styles.checkbox,

                      selectedNow &&
                        styles.checkboxSelected,
                    ]}
                  >
                    <Text
                      style={
                        styles.checkText
                      }
                    >
                      {selectedNow
                        ? '✓'
                        : ''}
                    </Text>
                  </View>

                  <View
                    style={
                      styles.flex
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
                        styles.sessionStatus
                      }
                    >
                      {session.status
                        .split(
                          '_',
                        )
                        .join(
                          ' '
                        )
                        .toLowerCase()}
                    </Text>
                  </View>
                </Pressable>

                {canEdit ? (
                  <Pressable
                    onPress={() =>
                      selectSameWeekday(
                        session,
                      )
                    }
                    style={
                      styles.weekdayButton
                    }
                  >
                    <Text
                      style={
                        styles.weekdayText
                      }
                    >
                      Select remaining same weekday
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          },
        )}

        {!!selected.length && (
          <View
            style={
              styles.actionPanel
            }
          >
            <Text
              style={
                styles.actionTitle
              }
            >
              {
                selected.length ===
                1
                  ? 'Selected session'
                  : `${selected.length} selected sessions`
              }
            </Text>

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
                styles.primaryButton
              }
            >
              <Text
                style={
                  styles.primaryText
                }
              >
                {selected.length ===
                1
                  ? 'Change date or time'
                  : 'Change start time'}
              </Text>
            </Pressable>

            <View
              style={
                styles.divider
              }
            />

            <Text
              style={
                styles.removeTitle
              }
            >
              Remove selected care date{selected.length ===
              1
                ? ''
                : 's'}
            </Text>

            <TextInput
              multiline
              value={
                cancellationReason
              }
              onChangeText={
                setCancellationReason
              }
              placeholder="Reason for removing these care dates"
              placeholderTextColor={
                theme.colors.textSecondary
              }
              style={
                styles.reasonInput
              }
            />

            <Pressable
              disabled={
                busy
              }
              onPress={() =>
                void removeSelected()
              }
              style={
                styles.dangerButton
              }
            >
              <Text
                style={
                  styles.dangerText
                }
              >
                Remove selected
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {contract &&
      firstSelected ? (
        <ContractScheduleSheet
          visible={
            schedulerOpen
          }
          mode={
            selected.length ===
            1
              ? 'SINGLE'
              : 'MULTIPLE'
          }
          title={
            selected.length ===
            1
              ? 'Change care session'
              : 'Change selected sessions'
          }
          initialDate={kampalaDateKey(
            firstSelected.scheduledStartAt,
          )}
          originalDate={kampalaDateKey(
            firstSelected.scheduledStartAt,
          )}
          initialTime={kampalaTimeKey(
            firstSelected.scheduledStartAt,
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
            selected.length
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
      ) : null}
    </>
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
        130,

      gap:
        theme.spacing.sm,
    },

    center: {
      flex: 1,
      alignItems:
        'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.background,
    },

    header: {
      flexDirection:
        'row',
      alignItems:
        'flex-start',
      gap: 12,
      marginBottom: 10,
    },

    back: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems:
        'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    backText: {
      fontSize: 27,
      color:
        theme.colors.text,
    },

    flex: {
      flex: 1,
    },

    eyebrow: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.pageTitle,
      marginTop: 3,
      color:
        theme.colors.text,
    },

    subtitle: {
      ...theme.typography.body,
      marginTop: 5,
      color:
        theme.colors.textSecondary,
    },

    error: {
      padding: 14,
      borderRadius: 14,
      backgroundColor:
        theme.colors.dangerSoft,
    },

    errorText: {
      ...theme.typography.body,
      color:
        theme.colors.danger,
    },

    summary: {
      flexDirection:
        'row',
      alignItems:
        'center',
      gap: 12,
      padding: 16,
      borderRadius: 18,
      marginBottom: 4,
      backgroundColor:
        theme.colors.primarySoft,
    },

    summaryNumber: {
      fontSize: 34,
      fontWeight:
        '700',
      color:
        theme.colors.primary,
    },

    summaryTitle: {
      ...theme.typography.headline,
      color:
        theme.colors.text,
    },

    summaryBody: {
      ...theme.typography.caption,
      marginTop: 2,
      color:
        theme.colors.textSecondary,
    },

    clear: {
      ...theme.typography.button,
      color:
        theme.colors.primary,
    },

    sessionCard: {
      padding: 14,
      borderRadius: 17,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    sessionCardSelected: {
      borderColor:
        theme.colors.primary,
      backgroundColor:
        theme.colors.primarySoft,
    },

    sessionCardDisabled: {
      opacity: 0.55,
    },

    sessionMain: {
      flexDirection:
        'row',
      alignItems:
        'center',
      gap: 12,
    },

    checkbox: {
      width: 28,
      height: 28,
      borderRadius: 9,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    checkboxSelected: {
      backgroundColor:
        theme.colors.primary,
      borderColor:
        theme.colors.primary,
    },

    checkText: {
      ...theme.typography.label,
      color:
        theme.colors.textInverse,
    },

    sessionDate: {
      ...theme.typography.headline,
      color:
        theme.colors.text,
    },

    sessionStatus: {
      ...theme.typography.caption,
      marginTop: 3,
      textTransform:
        'capitalize',
      color:
        theme.colors.textSecondary,
    },

    weekdayButton: {
      alignSelf:
        'flex-start',
      marginTop: 10,
      paddingHorizontal: 12,
      minHeight: 38,
      borderRadius: 12,
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.surfaceMuted,
    },

    weekdayText: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    actionPanel: {
      marginTop: 8,
      padding: 17,
      borderRadius: 20,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    actionTitle: {
      ...theme.typography.sectionTitle,
      color:
        theme.colors.text,
    },

    primaryButton: {
      marginTop: 12,
      minHeight: 52,
      borderRadius: 16,
      alignItems:
        'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.primary,
    },

    primaryText: {
      ...theme.typography.button,
      color:
        theme.colors.textInverse,
    },

    divider: {
      height:
        StyleSheet.hairlineWidth,
      marginVertical: 18,
      backgroundColor:
        theme.colors.divider,
    },

    removeTitle: {
      ...theme.typography.headline,
      color:
        theme.colors.text,
    },

    reasonInput: {
      minHeight: 88,
      marginTop: 10,
      padding: 13,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      textAlignVertical:
        'top',
      color:
        theme.colors.text,
      backgroundColor:
        theme.colors.background,
    },

    dangerButton: {
      marginTop: 10,
      minHeight: 48,
      borderRadius: 14,
      alignItems:
        'center',
      justifyContent:
        'center',
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
    },

    dangerText: {
      ...theme.typography.button,
      color:
        theme.colors.danger,
    },
  });
}
