import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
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
  ContractBillingPeriod,
  initiateContractBillingPeriodPayment,
  listContractBillingPeriods,
} from '@/lib/finance-api';

import {
  getUserErrorMessage,
} from '@/lib/user-error';

function money(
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

function dateLabel(
  value: string,
) {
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
}

function periodStatusLabel(
  status:
    ContractBillingPeriod['status'],
) {
  switch (status) {
    case 'OPEN':
      return 'In progress';

    case 'READY_FOR_PAYMENT':
      return 'Payment due';

    case 'PARTIALLY_PAID':
      return 'Partially paid';

    case 'PAID':
      return 'Paid';

    case 'VOID':
      return 'Closed';

    default:
      return status;
  }
}

export default function ContractPaymentsScreen() {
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

  const [
    periods,
    setPeriods,
  ] =
    useState<
      ContractBillingPeriod[]
    >([]);

  const [
    loading,
    setLoading,
  ] =
    useState(
      true,
    );

  const [
    refreshing,
    setRefreshing,
  ] =
    useState(
      false,
    );

  const [
    payingPeriodId,
    setPayingPeriodId,
  ] =
    useState<
      string | null
    >(null);

  const [
    error,
    setError,
  ] =
    useState('');

  const load =
    useCallback(
      async (
        refresh = false,
      ) => {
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
            await listContractBillingPeriods(
              contractId,
            );

          setPeriods(
            response.data ??
            [],
          );
        } catch (err) {
          setError(
            getUserErrorMessage(
              err,
              'We could not load contract payments.',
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

  async function pay(
    period:
      ContractBillingPeriod,
  ) {
    if (
      payingPeriodId ||
      period.outstandingAmount <=
        0
    ) {
      return;
    }

    setPayingPeriodId(
      period.id,
    );

    setError('');

    try {
      const response =
        await initiateContractBillingPeriodPayment(
          contractId,
          period.id,
        );

      const checkoutUrl =
        response.data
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
          'We could not start this contract payment.',
        ),
      );
    } finally {
      setPayingPeriodId(
        null,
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
          Loading contract payments…
        </Text>
      </View>
    );
  }

  return (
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
    >
      <View
        style={
          styles.header
        }
      >
        <Pressable
          accessibilityRole="button"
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
            styles.headerCopy
          }
        >
          <Text
            style={
              styles.eyebrow
            }
          >
            CONTRACT FINANCE
          </Text>

          <Text
            style={
              styles.title
            }
          >
            Contract payments
          </Text>

          <Text
            style={
              styles.subtitle
            }
          >
            Pay CareTake for completed contract care.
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

      {periods.length ===
      0 ? (
        <View
          style={
            styles.emptyCard
          }
        >
          <Text
            style={
              styles.emptyTitle
            }
          >
            No billing periods yet
          </Text>

          <Text
            style={
              styles.emptyBody
            }
          >
            Weekly contract bills will appear here as care sessions are completed.
          </Text>
        </View>
      ) : (
        periods.map(
          period => {
            const payable =
              (
                period.status ===
                  'READY_FOR_PAYMENT' ||
                period.status ===
                  'PARTIALLY_PAID'
              ) &&
              period.outstandingAmount >
                0;

            const paymentPending =
              period.clientPayments
                ?.some(
                  payment =>
                    payment.status ===
                      'PENDING' ||
                    payment.status ===
                      'PENDING_VERIFICATION',
                ) ??
              false;

            const currency =
              period.clientPayments
                ?.[0]
                ?.currency ??
              'UGX';

            return (
              <View
                key={
                  period.id
                }
                style={
                  styles.periodCard
                }
              >
                <View
                  style={
                    styles.periodTop
                  }
                >
                  <View
                    style={
                      styles.flex
                    }
                  >
                    <Text
                      style={
                        styles.periodTitle
                      }
                    >
                      Week {
                        period.periodNumber
                      }
                    </Text>

                    <Text
                      style={
                        styles.periodDates
                      }
                    >
                      {dateLabel(
                        period.periodStart,
                      )}
                      {' – '}
                      {dateLabel(
                        period.periodEnd,
                      )}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,

                      period.status ===
                      'PAID'
                        ? styles.statusPaid
                        : null,
                    ]}
                  >
                    <Text
                      style={
                        period.status ===
                        'PAID'
                          ? styles.statusPaidText
                          : styles.statusText
                      }
                    >
                      {periodStatusLabel(
                        period.status,
                      )}
                    </Text>
                  </View>
                </View>

                <View
                  style={
                    styles.divider
                  }
                />

                <Row
                  label="Care amount"
                  value={money(
                    period.amountDue,
                    currency,
                  )}
                  styles={
                    styles
                  }
                />

                {period.creditAmount >
                0 ? (
                  <Row
                    label="Credits"
                    value={money(
                      period.creditAmount,
                      currency,
                    )}
                    styles={
                      styles
                    }
                  />
                ) : null}

                <Row
                  label="Paid"
                  value={money(
                    period.amountConfirmedReceived,
                    currency,
                  )}
                  styles={
                    styles
                  }
                />

                <Row
                  label="Balance"
                  value={money(
                    period.outstandingAmount,
                    currency,
                  )}
                  strong
                  styles={
                    styles
                  }
                />

                {period.dueAt &&
                period.outstandingAmount >
                  0 ? (
                  <Text
                    style={
                      styles.dueText
                    }
                  >
                    Due {
                      dateLabel(
                        period.dueAt,
                      )
                    }
                  </Text>
                ) : null}

                {paymentPending ? (
                  <View
                    style={
                      styles.pendingBox
                    }
                  >
                    <Text
                      style={
                        styles.pendingTitle
                      }
                    >
                      Payment verification in progress
                    </Text>

                    <Text
                      style={
                        styles.pendingBody
                      }
                    >
                      CareTake is waiting for Flutterwave to verify this payment.
                    </Text>
                  </View>
                ) : payable ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={
                      payingPeriodId !==
                      null
                    }
                    onPress={() =>
                      void pay(
                        period,
                      )
                    }
                    style={[
                      styles.payButton,

                      payingPeriodId !==
                        null &&
                        styles.disabled,
                    ]}
                  >
                    {payingPeriodId ===
                    period.id ? (
                      <ActivityIndicator
                        color={
                          theme.colors.textInverse
                        }
                      />
                    ) : (
                      <Text
                        style={
                          styles.payButtonText
                        }
                      >
                        Pay CareTake
                      </Text>
                    )}
                  </Pressable>
                ) : period.status ===
                  'PAID' ? (
                  <View
                    style={
                      styles.paidBox
                    }
                  >
                    <Text
                      style={
                        styles.paidTitle
                      }
                    >
                      Payment complete
                    </Text>

                    <Text
                      style={
                        styles.paidBody
                      }
                    >
                      CareTake has received this weekly contract payment.
                    </Text>
                  </View>
                ) : period.status ===
                  'OPEN' ? (
                  <Text
                    style={
                      styles.openHint
                    }
                  >
                    This week is still in progress. The final bill will be calculated after its care sessions are resolved.
                  </Text>
                ) : null}
              </View>
            );
          },
        )
      )}
    </ScrollView>
  );
}

function Row({
  label,
  value,
  strong = false,
  styles,
}: {
  label: string;
  value: string;
  strong?: boolean;
  styles: ReturnType<
    typeof createStyles
  >;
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
        style={[
          styles.rowValue,

          strong &&
            styles.rowValueStrong,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function createStyles(
  theme: ReturnType<
    typeof useCaretakeTheme
  >,
) {
  return StyleSheet.create({
    screen: {
      flex:
        1,

      backgroundColor:
        theme.colors.background,
    },

    content: {
      padding:
        theme.spacing.lg,

      paddingBottom:
        60,

      gap:
        theme.spacing.md,
    },

    center: {
      flex:
        1,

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
        'flex-start',

      gap:
        theme.spacing.md,

      marginBottom:
        theme.spacing.sm,
    },

    back: {
      width:
        40,

      height:
        40,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        20,

      backgroundColor:
        theme.colors.surface,
    },

    backText: {
      fontSize:
        30,

      lineHeight:
        32,

      color:
        theme.colors.text,
    },

    headerCopy: {
      flex:
        1,
    },

    eyebrow: {
      ...theme.typography.caption,

      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.headline,

      marginTop:
        2,

      color:
        theme.colors.text,
    },

    subtitle: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.textSecondary,
    },

    periodCard: {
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

    periodTop: {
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

    periodTitle: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.text,
    },

    periodDates: {
      ...theme.typography.caption,

      marginTop:
        4,

      color:
        theme.colors.textSecondary,
    },

    statusPill: {
      paddingHorizontal:
        10,

      paddingVertical:
        6,

      borderRadius:
        theme.radius.pill,

      backgroundColor:
        theme.colors.primarySoft,
    },

    statusText: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    statusPaid: {
      backgroundColor:
        theme.colors.surfaceMuted,
    },

    statusPaidText: {
      ...theme.typography.label,

      color:
        theme.colors.text,
    },

    divider: {
      height:
        StyleSheet.hairlineWidth,

      marginVertical:
        theme.spacing.md,

      backgroundColor:
        theme.colors.divider,
    },

    row: {
      minHeight:
        38,

      flexDirection:
        'row',

      alignItems:
        'center',

      justifyContent:
        'space-between',

      gap:
        theme.spacing.md,
    },

    rowLabel: {
      ...theme.typography.body,

      color:
        theme.colors.textSecondary,
    },

    rowValue: {
      ...theme.typography.body,

      textAlign:
        'right',

      color:
        theme.colors.text,
    },

    rowValueStrong: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.text,
    },

    dueText: {
      ...theme.typography.caption,

      marginTop:
        theme.spacing.sm,

      textAlign:
        'right',

      color:
        theme.colors.textSecondary,
    },

    payButton: {
      minHeight:
        52,

      marginTop:
        theme.spacing.lg,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        theme.radius.lg,

      backgroundColor:
        theme.colors.primary,
    },

    payButtonText: {
      ...theme.typography.button,

      color:
        theme.colors.textInverse,
    },

    disabled: {
      opacity:
        0.55,
    },

    pendingBox: {
      marginTop:
        theme.spacing.lg,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.primarySoft,
    },

    pendingTitle: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    pendingBody: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.textSecondary,
    },

    paidBox: {
      marginTop:
        theme.spacing.lg,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      backgroundColor:
        theme.colors.surfaceMuted,
    },

    paidTitle: {
      ...theme.typography.label,

      color:
        theme.colors.text,
    },

    paidBody: {
      ...theme.typography.body,

      marginTop:
        4,

      color:
        theme.colors.textSecondary,
    },

    openHint: {
      ...theme.typography.caption,

      marginTop:
        theme.spacing.lg,

      padding:
        theme.spacing.md,

      borderRadius:
        theme.radius.md,

      color:
        theme.colors.textSecondary,

      backgroundColor:
        theme.colors.surfaceMuted,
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

    emptyCard: {
      padding:
        theme.spacing.xl,

      alignItems:
        'center',

      borderRadius:
        theme.radius.lg,

      backgroundColor:
        theme.colors.surface,
    },

    emptyTitle: {
      ...theme.typography.sectionTitle,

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
  });
}
