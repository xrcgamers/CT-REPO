import {
  useCallback,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  useFocusEffect,
} from 'expo-router';

import {
  confirmPhysicalPayment,
  listPhysicalPayments,
  PhysicalPayment,
} from '@/lib/finance-api';

import {
  theme,
} from '@/lib/theme';

function formatMoney(
  amount: number,
  currency = 'UGX',
) {
  return `${currency} ${Math.round(
    amount,
  ).toLocaleString()}`;
}

function paymentStatusLabel(
  status: PhysicalPayment['status'],
) {
  switch (status) {
    case 'DECLARED_BY_CLIENT':
      return 'Awaiting your confirmation';

    case 'PARTIALLY_CONFIRMED':
      return 'Partially confirmed';

    case 'CONFIRMED_RECEIVED':
      return 'Confirmed received';

    case 'DISPUTED':
      return 'Payment issue';

    case 'CANCELLED':
      return 'Cancelled';

    default:
      return status;
  }
}

export default function CaretakerEarningsScreen() {
  const [
    payments,
    setPayments,
  ] = useState<PhysicalPayment[]>([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState<string | null>(
    null,
  );

  const [
    confirmingId,
    setConfirmingId,
  ] = useState<string | null>(
    null,
  );

  const [
    amountInputs,
    setAmountInputs,
  ] = useState<
    Record<string, string>
  >({});

  const loadPayments =
    useCallback(async () => {
      try {
        setError(null);

        const response =
          await listPhysicalPayments();

        setPayments(response.data);

        setAmountInputs(
          (current) => {
            const next = {
              ...current,
            };

            for (const payment of response.data) {
              if (
                next[payment.id] ===
                undefined
              ) {
                const remaining =
                  Math.max(
                    0,
                    payment.declaredAmount -
                      payment.confirmedReceivedAmount,
                  );

                next[payment.id] =
                  String(
                    remaining ||
                      payment.declaredAmount,
                  );
              }
            }

            return next;
          },
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load earnings.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    }, []);

  useFocusEffect(
    useCallback(() => {
      void loadPayments();
    }, [loadPayments]),
  );

  const confirmedTotal =
    useMemo(
      () =>
        payments.reduce(
          (total, payment) =>
            total +
            payment.confirmedReceivedAmount,
          0,
        ),
      [payments],
    );

  const pendingPayments =
    useMemo(
      () =>
        payments.filter(
          (payment) =>
            payment.status ===
              'DECLARED_BY_CLIENT' ||
            payment.status ===
              'PARTIALLY_CONFIRMED',
        ),
      [payments],
    );

  const historyPayments =
    useMemo(
      () =>
        payments.filter(
          (payment) =>
            !pendingPayments.some(
              (pending) =>
                pending.id ===
                payment.id,
            ),
        ),
      [
        payments,
        pendingPayments,
      ],
    );

  async function handleConfirm(
    payment: PhysicalPayment,
  ) {
    const raw =
      amountInputs[
        payment.id
      ]?.trim();

    const amount =
      Number(raw);

    if (
      !raw ||
      !Number.isInteger(amount) ||
      amount <= 0
    ) {
      Alert.alert(
        'Enter a valid amount',
        'The amount received must be a whole number greater than zero.',
      );

      return;
    }

    const remaining =
      Math.max(
        0,
        payment.declaredAmount -
          payment.confirmedReceivedAmount,
      );

    if (
      remaining > 0 &&
      amount > remaining
    ) {
      Alert.alert(
        'Amount is too high',
        `The remaining declared amount is ${formatMoney(
          remaining,
          payment.currency,
        )}.`,
      );

      return;
    }

    Alert.alert(
      'Confirm payment received?',
      `You are confirming that you received ${formatMoney(
        amount,
        payment.currency,
      )}.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Confirm',
          onPress: () => {
            void submitConfirmation(
              payment,
              amount,
            );
          },
        },
      ],
    );
  }

  async function submitConfirmation(
    payment: PhysicalPayment,
    amount: number,
  ) {
    try {
      setConfirmingId(
        payment.id,
      );

      await confirmPhysicalPayment(
        payment.id,
        amount,
      );

      await loadPayments();
    } catch (err) {
      Alert.alert(
        'Could not confirm payment',
        err instanceof Error
          ? err.message
          : 'Please try again.',
      );
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <SafeAreaView
      style={styles.safe}
    >
      <ScrollView
        contentContainerStyle={
          styles.content
        }
        refreshControl={
          <RefreshControl
            refreshing={
              refreshing
            }
            onRefresh={() => {
              setRefreshing(
                true,
              );

              void loadPayments();
            }}
          />
        }
      >
        <Text
          style={styles.title}
        >
          Earnings
        </Text>

        <View
          style={styles.summary}
        >
          <Text
            style={
              styles.eyebrow
            }
          >
            CONFIRMED RECEIVED
          </Text>

          <Text
            style={
              styles.amount
            }
          >
            {formatMoney(
              confirmedTotal,
            )}
          </Text>

          <Text
            style={styles.body}
          >
            Payments you have
            confirmed receiving
            from clients.
          </Text>
        </View>

        {loading ? (
          <View
            style={
              styles.center
            }
          >
            <ActivityIndicator />
            <Text
              style={
                styles.muted
              }
            >
              Loading earnings…
            </Text>
          </View>
        ) : null}

        {!loading &&
        error ? (
          <View
            style={
              styles.errorCard
            }
          >
            <Text
              style={
                styles.errorTitle
              }
            >
              Could not load
              earnings
            </Text>

            <Text
              style={
                styles.errorText
              }
            >
              {error}
            </Text>

            <Pressable
              style={
                styles.secondaryButton
              }
              onPress={() => {
                setLoading(
                  true,
                );

                void loadPayments();
              }}
            >
              <Text
                style={
                  styles.secondaryButtonText
                }
              >
                Try again
              </Text>
            </Pressable>
          </View>
        ) : null}

        {!loading &&
        !error &&
        pendingPayments.length >
          0 ? (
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
              Payments to confirm
            </Text>

            <Text
              style={
                styles.sectionHint
              }
            >
              Confirm only what
              you actually
              received.
            </Text>

            {pendingPayments.map(
              (payment) => {
                const remaining =
                  Math.max(
                    0,
                    payment.declaredAmount -
                      payment.confirmedReceivedAmount,
                  );

                return (
                  <View
                    key={
                      payment.id
                    }
                    style={
                      styles.card
                    }
                  >
                    <View
                      style={
                        styles.row
                      }
                    >
                      <View
                        style={
                          styles.flex
                        }
                      >
                        <Text
                          style={
                            styles.cardLabel
                          }
                        >
                          Client
                          recorded
                        </Text>

                        <Text
                          style={
                            styles.cardAmount
                          }
                        >
                          {formatMoney(
                            payment.declaredAmount,
                            payment.currency,
                          )}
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
                          {paymentStatusLabel(
                            payment.status,
                          )}
                        </Text>
                      </View>
                    </View>

                    {payment.confirmedReceivedAmount >
                    0 ? (
                      <Text
                        style={
                          styles.detail
                        }
                      >
                        Already
                        confirmed:{' '}
                        {formatMoney(
                          payment.confirmedReceivedAmount,
                          payment.currency,
                        )}
                      </Text>
                    ) : null}

                    <Text
                      style={
                        styles.inputLabel
                      }
                    >
                      Amount you
                      received
                    </Text>

                    <TextInput
                      value={
                        amountInputs[
                          payment.id
                        ] ?? ''
                      }
                      onChangeText={(
                        value,
                      ) => {
                        const cleaned =
                          value.replace(
                            /[^0-9]/g,
                            '',
                          );

                        setAmountInputs(
                          (
                            current,
                          ) => ({
                            ...current,
                            [payment.id]:
                              cleaned,
                          }),
                        );
                      }}
                      keyboardType="number-pad"
                      placeholder={
                        String(
                          remaining,
                        )
                      }
                      placeholderTextColor={
                        theme
                          .colors
                          .muted
                      }
                      style={
                        styles.input
                      }
                    />

                    <Pressable
                      disabled={
                        confirmingId ===
                        payment.id
                      }
                      style={({
                        pressed,
                      }) => [
                        styles.primaryButton,
                        pressed &&
                          styles.pressed,
                        confirmingId ===
                          payment.id &&
                          styles.disabled,
                      ]}
                      onPress={() =>
                        void handleConfirm(
                          payment,
                        )
                      }
                    >
                      {confirmingId ===
                      payment.id ? (
                        <ActivityIndicator />
                      ) : (
                        <Text
                          style={
                            styles.primaryButtonText
                          }
                        >
                          Confirm
                          amount
                          received
                        </Text>
                      )}
                    </Pressable>
                  </View>
                );
              },
            )}
          </View>
        ) : null}

        {!loading &&
        !error &&
        pendingPayments.length ===
          0 ? (
          <View
            style={
              styles.empty
            }
          >
            <Text
              style={
                styles.emptyTitle
              }
            >
              No payments waiting
            </Text>

            <Text
              style={
                styles.emptyBody
              }
            >
              Client payment
              records that need
              your confirmation
              will appear here.
            </Text>
          </View>
        ) : null}

        {!loading &&
        !error &&
        historyPayments.length >
          0 ? (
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
              Payment history
            </Text>

            {historyPayments.map(
              (payment) => (
                <View
                  key={
                    payment.id
                  }
                  style={
                    styles.historyCard
                  }
                >
                  <View
                    style={
                      styles.row
                    }
                  >
                    <View>
                      <Text
                        style={
                          styles.cardAmount
                        }
                      >
                        {formatMoney(
                          payment.confirmedReceivedAmount,
                          payment.currency,
                        )}
                      </Text>

                      <Text
                        style={
                          styles.detail
                        }
                      >
                        {paymentStatusLabel(
                          payment.status,
                        )}
                      </Text>
                    </View>
                  </View>
                </View>
              ),
            )}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.midnight,
    },

    content: {
      padding: 20,
      paddingBottom: 48,
    },

    title: {
      color:
        theme.colors.white,
      fontSize: 28,
      fontWeight: '800',
    },

    summary: {
      marginTop: 22,
      padding: 20,
      borderRadius: 22,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.primaryDark,
    },

    eyebrow: {
      color:
        theme.colors.primaryLight,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.6,
    },

    amount: {
      marginTop: 10,
      color:
        theme.colors.white,
      fontSize: 34,
      fontWeight: '900',
    },

    body: {
      marginTop: 8,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 19,
    },

    center: {
      marginTop: 40,
      alignItems: 'center',
      gap: 12,
    },

    muted: {
      color:
        theme.colors.muted,
    },

    section: {
      marginTop: 28,
    },

    sectionTitle: {
      color:
        theme.colors.white,
      fontSize: 18,
      fontWeight: '800',
    },

    sectionHint: {
      marginTop: 5,
      marginBottom: 12,
      color:
        theme.colors.muted,
      fontSize: 12,
    },

    card: {
      marginTop: 12,
      padding: 18,
      borderRadius: 20,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.divider,
    },

    historyCard: {
      marginTop: 10,
      padding: 16,
      borderRadius: 18,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.divider,
    },

    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },

    flex: {
      flex: 1,
    },

    cardLabel: {
      color:
        theme.colors.muted,
      fontSize: 11,
      fontWeight: '700',
    },

    cardAmount: {
      marginTop: 4,
      color:
        theme.colors.white,
      fontSize: 20,
      fontWeight: '900',
    },

    statusPill: {
      maxWidth: 130,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor:
        theme.colors.card,
    },

    statusText: {
      color:
        theme.colors.primaryLight,
      fontSize: 10,
      textAlign: 'center',
      fontWeight: '800',
    },

    detail: {
      marginTop: 10,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 18,
    },

    inputLabel: {
      marginTop: 18,
      marginBottom: 7,
      color:
        theme.colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },

    input: {
      height: 50,
      paddingHorizontal: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.onyx,
      color:
        theme.colors.white,
      fontSize: 17,
      fontWeight: '700',
    },

    primaryButton: {
      marginTop: 14,
      minHeight: 50,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primary,
    },

    primaryButtonText: {
      color:
        theme.colors.white,
      fontSize: 14,
      fontWeight: '900',
    },

    secondaryButton: {
      marginTop: 14,
      alignSelf: 'flex-start',
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    secondaryButtonText: {
      color:
        theme.colors.white,
      fontWeight: '800',
    },

    pressed: {
      opacity: 0.8,
    },

    disabled: {
      opacity: 0.55,
    },

    empty: {
      marginTop: 34,
      padding: 26,
      alignItems: 'center',
    },

    emptyTitle: {
      color:
        theme.colors.white,
      fontSize: 17,
      fontWeight: '800',
    },

    emptyBody: {
      marginTop: 8,
      maxWidth: 320,
      color:
        theme.colors.muted,
      textAlign: 'center',
      lineHeight: 20,
    },

    errorCard: {
      marginTop: 24,
      padding: 18,
      borderRadius: 18,
      borderWidth: 1,
      borderColor:
        theme.colors.error,
      backgroundColor:
        theme.colors.onyx,
    },

    errorTitle: {
      color:
        theme.colors.white,
      fontWeight: '800',
    },

    errorText: {
      marginTop: 6,
      color:
        theme.colors.muted,
      lineHeight: 19,
    },
  });