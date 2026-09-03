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
  TextInput,
  View,
} from 'react-native';

import {
  router,
  useLocalSearchParams,
} from 'expo-router';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  useAuth,
} from '@/context/auth-context';

import {
  getSession,
  type MobileSession,
} from '@/lib/session-api';

import {
  declarePhysicalPayment,
  listPhysicalPayments,
  type PhysicalPayment,
} from '@/lib/finance-api';

import {
  theme,
} from '@/lib/theme';

export default function SessionDetailsScreen() {
  const { sessionId } =
    useLocalSearchParams<{
      sessionId?: string;
    }>();

  const { session } =
    useAuth();

  const [
    liveSession,
    setLiveSession,
  ] =
    useState<MobileSession | null>(
      null,
    );

  const [
    payment,
    setPayment,
  ] =
    useState<PhysicalPayment | null>(
      null,
    );

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState<string | null>(
      null,
    );

  const [
    paymentFormOpen,
    setPaymentFormOpen,
  ] =
    useState(false);

  const [
    amountPaid,
    setAmountPaid,
  ] =
    useState('');

  const [
    notes,
    setNotes,
  ] =
    useState('');

  const [
    submitting,
    setSubmitting,
  ] =
    useState(false);

  const [
    paymentError,
    setPaymentError,
  ] =
    useState<string | null>(
      null,
    );

  const load = useCallback(
    async () => {
      if (
        !session?.accessToken ||
        !sessionId
      ) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const [
          sessionResponse,
          paymentsResponse,
        ] =
          await Promise.all([
            getSession(
              session.accessToken,
              sessionId,
            ),

            listPhysicalPayments(),
          ]);

        const loadedSession =
          sessionResponse.data;

        setLiveSession(
          loadedSession,
        );

        const existingPayment =
          paymentsResponse.data.find(
            (item) =>
              item.bookingId ===
              loadedSession.bookingId,
          ) ?? null;

        setPayment(
          existingPayment,
        );

        if (
          loadedSession.billing &&
          !existingPayment
        ) {
          setAmountPaid(
            String(
              loadedSession.billing
                .expectedAmount,
            ),
          );
        }
      } catch (e: any) {
        setError(
          e?.message ||
            'We could not load this session.',
        );
      } finally {
        setLoading(false);
      }
    },
    [
      session?.accessToken,
      sessionId,
    ],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function submitPayment() {
    if (
      !sessionId ||
      !liveSession
    ) {
      return;
    }

    const normalized =
      amountPaid.replace(
        /[^0-9]/g,
        '',
      );

    const declaredAmount =
      Number(normalized);

    if (
      !Number.isInteger(
        declaredAmount,
      ) ||
      declaredAmount < 1
    ) {
      setPaymentError(
        'Enter the amount you actually paid.',
      );
      return;
    }

    if (
      notes.trim().length >
      1000
    ) {
      setPaymentError(
        'Notes must be 1,000 characters or fewer.',
      );
      return;
    }

    try {
      setSubmitting(true);
      setPaymentError(null);

      const response =
        await declarePhysicalPayment(
          sessionId,
          declaredAmount,
          notes,
        );

      setPayment(
        response.data.payment,
      );

      setPaymentFormOpen(
        false,
      );
    } catch (e: any) {
      setPaymentError(
        e?.message ||
          'We could not record this payment.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const billing =
    liveSession?.billing ??
    null;

  return (
    <SafeAreaView
      style={styles.safe}
    >
      <ScrollView
        contentContainerStyle={
          styles.screen
        }
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          style={styles.backButton}
          onPress={() =>
            router.replace(
              '/(client)/recent',
            )
          }
        >
          <Text
            style={styles.backText}
          >
            ‹ Recent
          </Text>
        </Pressable>

        <Text style={styles.title}>
          Session details
        </Text>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator
              color={
                theme.colors.primary
              }
            />

            <Text style={styles.muted}>
              Loading session…
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text
              style={styles.errorText}
            >
              {error}
            </Text>

            <Pressable
              onPress={() =>
                void load()
              }
            >
              <Text
                style={styles.retry}
              >
                Try again
              </Text>
            </Pressable>
          </View>
        ) : null}

        {liveSession ? (
          <>
            <View style={styles.card}>
              <View
                style={styles.cardTop}
              >
                <View>
                  <Text
                    style={
                      styles.service
                    }
                  >
                    {serviceLabel(
                      liveSession
                        .booking
                        .serviceType,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.reference
                    }
                  >
                    {
                      liveSession
                        .publicCode
                    }
                  </Text>
                </View>

                <View
                  style={
                    styles.completedPill
                  }
                >
                  <Text
                    style={
                      styles.completedText
                    }
                  >
                    {statusLabel(
                      liveSession
                        .status,
                    )}
                  </Text>
                </View>
              </View>

              <View
                style={
                  styles.divider
                }
              />

              <Detail
                label="Started"
                value={formatDateTime(
                  liveSession
                    .startedAt,
                )}
              />

              <Detail
                label="Finished"
                value={formatDateTime(
                  liveSession
                    .finishRequestedAt,
                )}
              />

              <Detail
                label="Care time"
                value={formatWorkedTime(
                  liveSession
                    .actualWorkedSeconds,
                )}
              />

              <Detail
                label="Caretaker"
                value={[
                  liveSession
                    .caretaker.user
                    .firstName,
                  liveSession
                    .caretaker.user
                    .lastName,
                ]
                  .filter(Boolean)
                  .join(' ')}
              />

              <Detail
                label="Location"
                value={
                  liveSession.booking
                    .serviceLocation
                    .label ||
                  liveSession.booking
                    .serviceLocation
                    .addressText
                }
              />
            </View>

            {billing ? (
  <View style={styles.card}>
    <Text style={styles.sectionEyebrow}>
      PAYMENT SUMMARY
    </Text>

    <Text style={styles.sectionTitle}>
      Care payment
    </Text>

    <View style={styles.divider} />

    <Detail
      label="Care time"
      value={formatMinutes(
        billing.actualBillableMinutes,
      )}
    />

    <Detail
      label="Rate"
      value={`${formatMoney(
        billing.hourlyRate,
        billing.currency,
      )} / hour`}
    />

    <View style={styles.amountRow}>
      <Text style={styles.amountLabel}>
        Amount due
      </Text>

      <Text style={styles.amountValue}>
        {formatMoney(
          billing.expectedAmount,
          billing.currency,
        )}
      </Text>
    </View>
  </View>
) : (
  <View style={styles.card}>
    <Text style={styles.sectionEyebrow}>
      PAYMENT
    </Text>

    <Text style={styles.sectionTitle}>
      Payment summary unavailable
    </Text>

    <Text style={styles.paymentHint}>
      This booking was created before pricing was recorded for the session.
    </Text>
  </View>
)}
            {payment ? (
              <PaymentStatusCard
                payment={payment}
              />
            ) : billing ? (
              <View style={styles.card}>
                <Text
                  style={
                    styles.sectionTitle
                  }
                >
                  Have you paid?
                </Text>

                {!paymentFormOpen ? (
                  <>
                    <Text
                      style={
                        styles.paymentHint
                      }
                    >
                      Only confirm this
                      after you have
                      actually paid the
                      caretaker.
                    </Text>

                    <Pressable
                      style={
                        styles.primaryButton
                      }
                      onPress={() => {
                        setPaymentError(
                          null,
                        );

                        setPaymentFormOpen(
                          true,
                        );
                      }}
                    >
                      <Text
                        style={
                          styles.primaryButtonText
                        }
                      >
                        I paid the
                        caretaker
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Text
                      style={
                        styles.inputLabel
                      }
                    >
                      Amount actually paid
                    </Text>

                    <View
                      style={
                        styles.moneyInput
                      }
                    >
                      <Text
                        style={
                          styles.currency
                        }
                      >
                        {
                          billing.currency
                        }
                      </Text>

                      <TextInput
                        style={
                          styles.input
                        }
                        value={
                          amountPaid
                        }
                        onChangeText={(
                          value,
                        ) => {
                          setAmountPaid(
                            value.replace(
                              /[^0-9]/g,
                              '',
                            ),
                          );

                          setPaymentError(
                            null,
                          );
                        }}
                        keyboardType="number-pad"
                        placeholder="Amount paid"
                        placeholderTextColor={
                          theme.colors
                            .muted
                        }
                      />
                    </View>

                    <Text
                      style={
                        styles.expectedText
                      }
                    >
                      Expected:{' '}
                      {formatMoney(
                        billing.expectedAmount,
                        billing.currency,
                      )}
                    </Text>

                    <Text
                      style={[
                        styles.inputLabel,
                        {
                          marginTop: 18,
                        },
                      ]}
                    >
                      Note
                      <Text
                        style={
                          styles.optional
                        }
                      >
                        {' '}
                        (optional)
                      </Text>
                    </Text>

                    <TextInput
                      style={
                        styles.notesInput
                      }
                      value={notes}
                      onChangeText={
                        setNotes
                      }
                      maxLength={1000}
                      multiline
                      placeholder="Add a note if needed"
                      placeholderTextColor={
                        theme.colors
                          .muted
                      }
                    />

                    {paymentError ? (
                      <Text
                        style={
                          styles
                            .formError
                        }
                      >
                        {paymentError}
                      </Text>
                    ) : null}

                    <Pressable
                      style={[
                        styles.primaryButton,
                        submitting &&
                          styles
                            .buttonDisabled,
                      ]}
                      onPress={() =>
                        void submitPayment()
                      }
                      disabled={
                        submitting
                      }
                    >
                      {submitting ? (
                        <ActivityIndicator
                          color={
                            theme.colors
                              .midnight
                          }
                        />
                      ) : (
                        <Text
                          style={
                            styles
                              .primaryButtonText
                          }
                        >
                          Confirm payment
                        </Text>
                      )}
                    </Pressable>

                    <Pressable
                      style={
                        styles.secondaryButton
                      }
                      onPress={() => {
                        setPaymentFormOpen(
                          false,
                        );

                        setPaymentError(
                          null,
                        );
                      }}
                      disabled={
                        submitting
                      }
                    >
                      <Text
                        style={
                          styles
                            .secondaryButtonText
                        }
                      >
                        Cancel
                      </Text>
                    </Pressable>
                  </>
                )}
              </View>
            ) : null}

            {liveSession.activities
              .length > 0 ? (
              <View style={styles.card}>
                <Text
                  style={
                    styles.sectionEyebrow
                  }
                >
                  SESSION
                </Text>

                <Text
                  style={
                    styles.sectionTitle
                  }
                >
                  Activities
                </Text>

                <View
                  style={
                    styles.divider
                  }
                />

                {liveSession.activities.map(
                  (
                    activity,
                    index,
                  ) => (
                    <View
                      key={
                        activity.id
                      }
                      style={[
                        styles.activity,
                        index !==
                          liveSession
                            .activities
                            .length -
                            1 &&
                          styles
                            .activityBorder,
                      ]}
                    >
                      <View
                        style={
                          styles
                            .activityText
                        }
                      >
                        <Text
                          style={
                            styles
                              .activityTitle
                          }
                        >
                          {
                            activity.title
                          }
                        </Text>

                        {activity.description ? (
                          <Text
                            style={
                              styles
                                .activityDescription
                            }
                          >
                            {
                              activity.description
                            }
                          </Text>
                        ) : null}
                      </View>

                      <Text
                        style={
                          styles
                            .activityStatus
                        }
                      >
                        {activityStatusLabel(
                          activity.status,
                        )}
                      </Text>
                    </View>
                  ),
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function PaymentStatusCard({
  payment,
}: {
  payment: PhysicalPayment;
}) {
  return (
    <View style={styles.card}>
      <Text
        style={styles.sectionEyebrow}
      >
        PAYMENT
      </Text>

      <Text
        style={styles.sectionTitle}
      >
        {paymentStatusTitle(
          payment.status,
        )}
      </Text>

      <Text
        style={styles.paymentHint}
      >
        {paymentStatusDescription(
          payment.status,
        )}
      </Text>

      <View style={styles.divider} />

      <Detail
        label="Declared"
        value={formatMoney(
          payment.declaredAmount,
          payment.currency,
        )}
      />

      {payment.confirmedReceivedAmount >
      0 ? (
        <Detail
          label="Confirmed"
          value={formatMoney(
            payment
              .confirmedReceivedAmount,
            payment.currency,
          )}
        />
      ) : null}
    </View>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detail}>
      <Text
        style={styles.detailLabel}
      >
        {label}
      </Text>

      <Text
        style={styles.detailValue}
      >
        {value}
      </Text>
    </View>
  );
}

function formatWorkedTime(
  seconds?: number | null,
) {
  if (
    seconds === null ||
    seconds === undefined
  ) {
    return 'Not available';
  }

  return formatMinutes(
    Math.ceil(
      seconds / 60,
    ),
  );
}

function formatMinutes(
  minutes: number,
) {
  const hours =
    Math.floor(minutes / 60);

  const remainder =
    minutes % 60;

  if (!hours) {
    return `${remainder} min`;
  }

  if (!remainder) {
    return `${hours} ${
      hours === 1
        ? 'hr'
        : 'hrs'
    }`;
  }

  return `${hours} hr ${remainder} min`;
}

function formatDateTime(
  value?: string | null,
) {
  if (!value) {
    return 'Not available';
  }

  return new Date(
    value,
  ).toLocaleString(
    [],
    {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    },
  );
}

function formatMoney(
  amount: number,
  currency: string,
) {
  return `${currency} ${Math.round(
    amount,
  ).toLocaleString()}`;
}

function serviceLabel(
  value: string,
) {
  switch (value) {
    case 'BABY_CARE':
      return 'Baby Care';

    case 'ELDERLY_CARE':
      return 'Elderly Care';

    case 'SPECIAL_NEEDS_CARE':
      return 'Special Needs Care';

    case 'HOME_CARE':
      return 'Home Care';

    default:
      return 'Care';
  }
}

function statusLabel(
  value: string,
) {
  switch (value) {
    case 'COMPLETED':
    case 'COMPLETED_AUTO':
      return 'Completed';

    default:
      return value;
  }
}

function activityStatusLabel(
  value: string,
) {
  switch (value) {
    case 'COMPLETED':
      return 'Completed';

    case 'CANNOT_PERFORM':
      return 'Could not complete';

    case 'REQUIRES_REVIEW':
      return 'Needs review';

    case 'IN_PROGRESS':
      return 'In progress';

    case 'PENDING':
      return 'Not started';

    default:
      return value;
  }
}

function paymentStatusTitle(
  value: string,
) {
  switch (value) {
    case 'DECLARED_BY_CLIENT':
      return 'Waiting for caretaker confirmation';

    case 'PARTIALLY_CONFIRMED':
      return 'Partially confirmed';

    case 'CONFIRMED_RECEIVED':
      return 'Payment confirmed';

    case 'DISPUTED':
      return 'Payment needs review';

    case 'CANCELLED':
      return 'Payment cancelled';

    default:
      return 'Payment recorded';
  }
}

function paymentStatusDescription(
  value: string,
) {
  switch (value) {
    case 'DECLARED_BY_CLIENT':
      return 'You recorded the payment. The caretaker now needs to confirm what they received.';

    case 'PARTIALLY_CONFIRMED':
      return 'The caretaker has confirmed part of the amount you declared.';

    case 'CONFIRMED_RECEIVED':
      return 'The caretaker confirmed receiving the payment.';

    case 'DISPUTED':
      return 'There is a difference that needs review.';

    case 'CANCELLED':
      return 'This payment record is no longer active.';

    default:
      return 'Payment information is available for this session.';
  }
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.midnight,
    },

    screen: {
      flexGrow: 1,
      padding: 20,
      paddingBottom: 50,
    },

    backButton: {
      alignSelf: 'flex-start',
      marginBottom: 12,
      paddingVertical: 6,
    },

    backText: {
      color:
        theme.colors.primaryLight,
      fontSize: 13,
      fontWeight: '700',
    },

    title: {
      color:
        theme.colors.white,
      fontSize: 28,
      fontWeight: '800',
      marginBottom: 22,
    },

    center: {
      paddingVertical: 50,
      alignItems: 'center',
    },

    muted: {
      marginTop: 10,
      color:
        theme.colors.muted,
    },

    errorBox: {
      padding: 16,
      borderRadius: 16,
      backgroundColor:
        'rgba(231,76,60,.08)',
      borderWidth: 1,
      borderColor:
        'rgba(231,76,60,.4)',
    },

    errorText: {
      color: '#FF9C91',
    },

    retry: {
      marginTop: 10,
      color:
        theme.colors.primaryLight,
      fontWeight: '800',
    },

    card: {
      marginBottom: 14,
      padding: 18,
      borderRadius: 20,
      backgroundColor:
        theme.colors.onyx,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    cardTop: {
      flexDirection: 'row',
      justifyContent:
        'space-between',
      alignItems: 'flex-start',
      gap: 12,
    },

    service: {
      color:
        theme.colors.white,
      fontSize: 20,
      fontWeight: '800',
    },

    reference: {
      marginTop: 4,
      color:
        theme.colors.muted,
      fontSize: 10,
    },

    completedPill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor:
        'rgba(46,204,113,.10)',
    },

    completedText: {
      color:
        theme.colors.success,
      fontSize: 10,
      fontWeight: '800',
    },

    divider: {
      marginVertical: 18,
      height:
        StyleSheet.hairlineWidth,
      backgroundColor:
        theme.colors.divider,
    },

    detail: {
      marginBottom: 12,
      flexDirection: 'row',
    },

    detailLabel: {
      width: 90,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    detailValue: {
      flex: 1,
      color:
        theme.colors
          .textSecondary,
      fontSize: 13,
      fontWeight: '600',
    },

    sectionEyebrow: {
      color:
        theme.colors.primaryLight,
      fontSize: 9,
      fontWeight: '900',
      letterSpacing: 1,
    },

    sectionTitle: {
      marginTop: 5,
      color:
        theme.colors.white,
      fontSize: 18,
      fontWeight: '800',
    },

    amountRow: {
      marginTop: 6,
      paddingTop: 16,
      borderTopWidth:
        StyleSheet.hairlineWidth,
      borderTopColor:
        theme.colors.divider,
      flexDirection: 'row',
      justifyContent:
        'space-between',
      alignItems: 'center',
      gap: 15,
    },

    amountLabel: {
      color:
        theme.colors
          .textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },

    amountValue: {
      color:
        theme.colors.white,
      fontSize: 22,
      fontWeight: '800',
    },

    paymentHint: {
      marginTop: 12,
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 19,
    },

    primaryButton: {
      minHeight: 52,
      marginTop: 20,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.primary,
      paddingHorizontal: 18,
    },

    primaryButtonText: {
      color:
        theme.colors.midnight,
      fontSize: 14,
      fontWeight: '800',
    },

    secondaryButton: {
      minHeight: 48,
      marginTop: 9,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    secondaryButtonText: {
      color:
        theme.colors
          .textSecondary,
      fontWeight: '700',
    },

    buttonDisabled: {
      opacity: 0.55,
    },

    inputLabel: {
      marginTop: 20,
      marginBottom: 8,
      color:
        theme.colors
          .textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },

    optional: {
      color:
        theme.colors.muted,
      fontWeight: '500',
    },

    moneyInput: {
      minHeight: 54,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      borderRadius: 16,
      flexDirection: 'row',
      alignItems: 'center',
      overflow: 'hidden',
    },

    currency: {
      paddingHorizontal: 14,
      color:
        theme.colors
          .primaryLight,
      fontSize: 12,
      fontWeight: '800',
    },

    input: {
      flex: 1,
      minHeight: 54,
      paddingHorizontal: 12,
      color:
        theme.colors.white,
      fontSize: 17,
      fontWeight: '700',
      outlineStyle: 'none',
    } as any,

    expectedText: {
      marginTop: 7,
      color:
        theme.colors.muted,
      fontSize: 11,
    },

    notesInput: {
      minHeight: 95,
      padding: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      borderRadius: 16,
      color:
        theme.colors.white,
      textAlignVertical: 'top',
      outlineStyle: 'none',
    } as any,

    formError: {
      marginTop: 10,
      color:
        theme.colors.error,
      fontSize: 12,
    },

    activity: {
      paddingVertical: 13,
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
    },

    activityBorder: {
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      borderBottomColor:
        theme.colors.divider,
    },

    activityText: {
      flex: 1,
    },

    activityTitle: {
      color:
        theme.colors
          .textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },

    activityDescription: {
      marginTop: 4,
      color:
        theme.colors.muted,
      fontSize: 11,
      lineHeight: 17,
    },

    activityStatus: {
      color:
        theme.colors.primaryLight,
      fontSize: 10,
      fontWeight: '800',
    },
  });