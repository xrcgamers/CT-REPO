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
  View,
} from 'react-native';

import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  acceptContractTimeChange,
  declineContractTimeChange,
  getCaretakerContract,
} from '@/lib/caretaker-contracts-api';

import type {
  CaretakerContractDetail,
  CaretakerContractSession,
} from '@/lib/caretaker-contracts-api';

import {
  mobileTheme as theme,
} from '@/features/mobile/ui/theme';

import {
  KeepOriginalScheduleSheet,
} from '@/features/contracts/schedule/KeepOriginalScheduleSheet';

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

export default function CaretakerContractSessionDetailScreen() {
  const params =
    useLocalSearchParams<{
      contractId?:
        | string
        | string[];

      sessionId?:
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

  const sessionId =
    useMemo(
      () => {
        const raw =
          Array.isArray(
            params.sessionId,
          )
            ? params
                .sessionId[0]
            : params
                .sessionId;

        return (
          raw?.trim() ??
          ''
        );
      },
      [
        params.sessionId,
      ],
    );

  const [
    contract,
    setContract,
  ] =
    useState<
      CaretakerContractDetail | null
    >(null);

  const [
    careSession,
    setCareSession,
  ] =
    useState<
      CaretakerContractSession | null
    >(null);

  const [
    loading,
    setLoading,
  ] =
    useState(
      true,
    );

  const [
    error,
    setError,
  ] =
    useState('');

  const [
    busy,
    setBusy,
  ] =
    useState(
      false,
    );

  const [
    keepOriginalOpen,
    setKeepOriginalOpen,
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
          const result =
            await getCaretakerContract(
              contractId,
            );

          const found =
            result.sessions.find(
              item =>
                item.id ===
                sessionId,
            );

          setContract(
            result,
          );

          setCareSession(
            found ??
            null,
          );

          if (!found) {
            setError(
              'This care session could not be found.',
            );
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'We could not load this care session.',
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

  async function acceptTimeChange() {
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

    setError(
      '',
    );

    try {
      await acceptContractTimeChange(
        contract.id,
        careSession.id,
      );

      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The schedule change could not be accepted.',
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  function declineTimeChange() {
    if (
      !contract ||
      !careSession ||
      busy
    ) {
      return;
    }

    setKeepOriginalOpen(
      true,
    );
  }

  async function submitTimeChangeDecline(
    reason: string,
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

    setError(
      '',
    );

    try {
      await declineContractTimeChange(
        contract.id,
        careSession.id,
        reason,
      );

      setKeepOriginalOpen(
        false,
      );

      await load();

      Alert.alert(
        'Original schedule kept',
        'Your explanation was sent to the client.',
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
            styles.loading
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
            styles.title
          }
        >
          Session unavailable
        </Text>

        <Text
          style={
            styles.body
          }
        >
          {error ||
            'This contract session is no longer available.'}
        </Text>

        <Pressable
          onPress={() =>
            safeBack('/(caretaker)/schedule')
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

  const location =
    contract
      .serviceLocation
      ?.label ||
    contract
      .serviceLocation
      ?.address ||
    contract
      .serviceLocation
      ?.addressLine1 ||
    'Care location';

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
            safeBack('/(caretaker)/schedule')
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
            styles.reference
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
              Client requested a schedule change
            </Text>

            <Text
              style={
                styles.noticeBody
              }
            >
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

            <Text
              style={
                styles.noticeHint
              }
            >
              Compare the requested schedule with the original before responding.
            </Text>

            <View
              style={
                styles.noticeActions
              }
            >
              <Pressable
                disabled={
                  busy
                }
                onPress={() =>
                  void declineTimeChange()
                }
                style={[
                  styles.noticeSecondary,

                  busy &&
                    styles.noticeDisabled,
                ]}
              >
                <Text
                  style={
                    styles.noticeSecondaryText
                  }
                >
                  Keep original
                </Text>
              </Pressable>

              <Pressable
                disabled={
                  busy
                }
                onPress={() =>
                  void acceptTimeChange()
                }
                style={[
                  styles.noticePrimary,

                  busy &&
                    styles.noticeDisabled,
                ]}
              >
                {busy ? (
                  <ActivityIndicator
                    color="#FFFFFF"
                  />
                ) : (
                  <Text
                    style={
                      styles.noticePrimaryText
                    }
                  >
                    Accept change
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      {careSession.timeChangeAcceptedAt ? (
        <View
          style={
            styles.responseCard
          }
        >
          <Text
            style={
              styles.responseAcceptedTitle
            }
          >
            Schedule change accepted
          </Text>

          <Text
            style={
              styles.responseBody
            }
          >
            You accepted the client's requested schedule.
          </Text>

          <View
            style={
              styles.responseDivider
            }
          />

          <Text
            style={
              styles.responseLabel
            }
          >
            Current schedule
          </Text>

          <Text
            style={
              styles.responseValue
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
            styles.responseCard
          }
        >
          <Text
            style={
              styles.responseRejectedTitle
            }
          >
            Original schedule kept
          </Text>

          <Text
            style={
              styles.responseBody
            }
          >
            You kept the original care schedule.
          </Text>

          <View
            style={
              styles.responseMessage
            }
          >
            <Text
              style={
                styles.responseLabel
              }
            >
              Message sent to client
            </Text>

            <Text
              style={
                styles.responseMessageText
              }
            >
              {
                careSession.timeChangeRejectionReason
              }
            </Text>
          </View>

          <View
            style={
              styles.responseDivider
            }
          />

          <Text
            style={
              styles.responseLabel
            }
          >
            Current schedule
          </Text>

          <Text
            style={
              styles.responseValue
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

          <Text
            style={
              styles.responseMeta
            }
          >
            Response sent{' '}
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

      <Pressable
        onPress={() =>
          router.push(
            `/(caretaker)/care-contracts/${contract.id}` as any,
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
          View contract
        </Text>
      </Pressable>
      </ScrollView>

      <KeepOriginalScheduleSheet
        visible={
          keepOriginalOpen
        }
        busy={
          busy
        }
        onClose={() =>
          setKeepOriginalOpen(
            false,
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

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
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
      gap: 12,
    },

    center: {
      flex: 1,
      padding: 24,
      alignItems:
        'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors.background,
    },

    loading: {
      marginTop: 10,
      color:
        theme.colors.textSecondary,
    },

    header: {
      flexDirection:
        'row',
      alignItems:
        'center',
      gap: 12,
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
      fontSize: 26,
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
      color:
        theme.colors.text,
    },

    hero: {
      padding: 18,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.primarySoft,
      gap: 8,
    },

    heroTop: {
      flexDirection:
        'row',
      alignItems:
        'flex-start',
      gap: 12,
    },

    service: {
      ...theme.typography.headline,
      color:
        theme.colors.text,
    },

    recipient: {
      ...theme.typography.body,
      marginTop: 3,
      color:
        theme.colors.textSecondary,
    },

    reference: {
      ...theme.typography.caption,
      color:
        theme.colors.primary,
    },

    statusPill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor:
        theme.colors.surface,
    },

    statusText: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    card: {
      padding: 18,
      borderRadius:
        theme.radius.lg,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    sectionTitle: {
      ...theme.typography.headline,
      marginBottom: 12,
      color:
        theme.colors.text,
    },

    row: {
      flexDirection:
        'row',
      gap: 12,
      paddingVertical: 9,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      borderBottomColor:
        theme.colors.divider,
    },

    rowLabel: {
      ...theme.typography.label,
      width: 90,
      color:
        theme.colors.textSecondary,
    },

    rowValue: {
      ...theme.typography.body,
      flex: 1,
      textAlign:
        'right',
      color:
        theme.colors.text,
    },

    label: {
      ...theme.typography.label,
      marginTop: 14,
      color:
        theme.colors.text,
    },

    body: {
      ...theme.typography.body,
      marginTop: 5,
      color:
        theme.colors.textSecondary,
    },

    notice: {
      marginTop: 14,
      padding: 14,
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
      marginTop: 4,
      color:
        theme.colors.text,
    },

    noticeHint: {
      ...theme.typography.caption,
      marginTop: 7,
      color:
        theme.colors.textSecondary,
    },

    noticeActions: {
      flexDirection:
        'row',

      gap:
        10,

      marginTop:
        14,
    },

    noticeSecondary: {
      flex:
        1,

      minHeight:
        48,

      borderRadius:
        theme.radius.md,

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

    noticeSecondaryText: {
      ...theme.typography.button,

      color:
        theme.colors.textSecondary,
    },

    noticePrimary: {
      flex:
        1.2,

      minHeight:
        48,

      borderRadius:
        theme.radius.md,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.primary,
    },

    noticePrimaryText: {
      ...theme.typography.button,

      color:
        '#FFFFFF',
    },

    noticeDisabled: {
      opacity:
        0.5,
    },

    responseCard: {
      padding:
        18,

      borderRadius:
        theme.radius.lg,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    responseAcceptedTitle: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    responseRejectedTitle: {
      ...theme.typography.label,

      color:
        theme.colors.text,
    },

    responseBody: {
      ...theme.typography.body,

      marginTop:
        6,

      color:
        theme.colors.textSecondary,
    },

    responseMessage: {
      marginTop:
        14,

      padding:
        14,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.primarySoft,
    },

    responseMessageText: {
      ...theme.typography.body,

      marginTop:
        5,

      color:
        theme.colors.text,
    },

    responseDivider: {
      height:
        StyleSheet.hairlineWidth,

      marginVertical:
        14,

      backgroundColor:
        theme.colors.divider,
    },

    responseLabel: {
      ...theme.typography.label,

      color:
        theme.colors.textSecondary,
    },

    responseValue: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.text,
    },

    responseMeta: {
      ...theme.typography.caption,

      marginTop:
        12,

      color:
        theme.colors.textSecondary,
    },

    primaryButton: {
      minHeight: 52,
      borderRadius:
        theme.radius.lg,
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

    secondaryButton: {
      marginTop: 18,
      paddingHorizontal: 18,
      minHeight: 46,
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
