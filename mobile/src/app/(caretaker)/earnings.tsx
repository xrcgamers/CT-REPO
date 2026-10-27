// CARETAKE_PAYMENT_UX_REDESIGN_V1
// CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1
import { typography as careTypography } from '@/design/typography';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';

import { mobileTheme as theme } from '@/design';
import {
  getCaretakerEarnings,
  getContractCaretakerPayouts,
  getSettlementStatus,
  initiateCommissionPayment,
  listCommissionPayments,
  type CaretakerEarningsData,
  type CaretakerEarningsJob,
  type CommissionPaymentTransaction,
  type ContractCaretakerPayout,
  type ContractCaretakerPayoutData,
} from '@/lib/finance-api';
import {
  getApiErrorCode,
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  CareTakePaymentSheet,
} from '@/components/finance/CareTakePaymentSheet';

type SettlementStatus = {
  currency: string;
  outstandingAmount: number;
  overdueAmount: number;
  thresholdAmount: number;
  settlementDeadlineDays: number;
  gracePeriodDays: number;
  paymentPendingAmount: number;
  matchingRestricted: boolean;
};

function money(amount: number, currency = 'UGX') {
  return `${currency} ${Math.round(amount).toLocaleString()}`;
}

function serviceLabel(value?: string | null) {
  if (!value) return 'Care session';
  return value
    .toLowerCase()
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function jobDate(job: CaretakerEarningsJob) {
  const raw =
    job.completedAt ??
    job.confirmedAt ??
    job.scheduledStartAt ??
    job.declaredAt;
  return new Date(raw).toLocaleDateString();
}

function paymentStatusLabel(job: CaretakerEarningsJob) {
  switch (job.paymentStatus) {
    case 'CONFIRMED_RECEIVED':
      return 'Payment received';
    case 'PARTIALLY_CONFIRMED':
      return 'Payment needs review';
    case 'DISPUTED':
      return 'Payment issue reported';
    case 'DECLARED_BY_CLIENT':
      return 'Waiting for confirmation';
    default:
      return 'Payment updated';
  }
}

function contractPayoutStatusLabel(
  payout:
    ContractCaretakerPayout,
) {
  switch (
    payout.status
  ) {
    case 'EARNED':
      return 'Earned';

    case 'PROCESSING':
      return 'Payout processing';

    case 'PAID':
      return 'Paid';

    case 'HELD':
      return 'Payout on hold';

    case 'FAILED':
      return 'Payout failed';

    case 'CANCELLED':
      return 'Cancelled';

    default:
      return 'Pending';
  }
}

function contractPayoutDate(
  payout:
    ContractCaretakerPayout,
) {
  const raw =
    payout.paidAt ??
    payout.earnedAt ??
    payout.session.serviceDate ??
    payout.createdAt;

  return new Date(
    raw,
  ).toLocaleDateString();
}

export default function CareTakerEarningsScreen() {
  const [earnings, setEarnings] =
    useState<CaretakerEarningsData | null>(null);

  const [
    contractPayouts,
    setContractPayouts,
  ] =
    useState<
      ContractCaretakerPayoutData | null
    >(null);
  const [settlement, setSettlement] =
    useState<SettlementStatus | null>(null);

  const [
    commissionPayments,
    setCommissionPayments,
  ] =
    useState<
      CommissionPaymentTransaction[]
    >([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentEmail, setPaymentEmail] = useState('');
  const [emailModal, setEmailModal] = useState(false);

  const [
    showPaymentSuccess,
    setShowPaymentSuccess,
  ] =
    useState(false);
  const [expandedId, setExpandedId] =
    useState<string | null>(null);

  const [
    expandedContractId,
    setExpandedContractId,
  ] =
    useState<
      string | null
    >(null);
  const [error, setError] = useState('');
  const checkoutOpenedRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setError('');
      const [
        earningsResponse,
        settlementResponse,
        contractPayoutResponse,
        commissionPaymentResponse,
      ] =
        await Promise.all([
          getCaretakerEarnings(),
          getSettlementStatus(),
          getContractCaretakerPayouts(),
          listCommissionPayments(),
        ]);

      setEarnings(
        earningsResponse.data,
      );

      setSettlement(
        settlementResponse.data,
      );

      setContractPayouts(
        contractPayoutResponse.data,
      );

      setCommissionPayments(
        commissionPaymentResponse.data,
      );
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not load your earnings. Pull down to try again.',
        ),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      state => {
        if (state === 'active' && checkoutOpenedRef.current) {
          checkoutOpenedRef.current = false;
          void load();
        }
      },
    );

    return () => subscription.remove();
  }, [load]);

  const activeCommissionPayment =
    commissionPayments.find(
      payment =>
        payment.status ===
          'CREATED' ||
        payment.status ===
          'PENDING' ||
        payment.status ===
          'PENDING_VERIFICATION',
    ) ??
    null;

  useEffect(
    () => {
      if (
        activeCommissionPayment?.status !==
        'PENDING_VERIFICATION'
      ) {
        return undefined;
      }

      const timer =
        setInterval(
          () => {
            void load();
          },
          4000,
        );

      return () =>
        clearInterval(
          timer,
        );
    },
    [
      activeCommissionPayment?.status,
      load,
    ],
  );

  async function beginCareTakePayment(email?: string) {
    if (paying) return;
    setPaying(true);
    setError('');

    try {
      const response =
        await initiateCommissionPayment(email);
      const url = response.data.checkoutUrl;

      if (
        response.data.status ===
          'SUCCESSFUL'
      ) {
        setEmailModal(
          false,
        );

        setShowPaymentSuccess(
          true,
        );

        await load();

        return;
      }

      if (
        response.pendingVerification ||
        response.data.status ===
          'PENDING_VERIFICATION'
      ) {
        setEmailModal(
          false,
        );

        await load();

        return;
      }

      if (
        !url ||
        !(await Linking.canOpenURL(url))
      ) {
        setError(
          'The secure CareTake checkout is unavailable right now. Please try again.',
        );
        return;
      }

      setEmailModal(false);
      checkoutOpenedRef.current = true;
      await Linking.openURL(url);
    } catch (e: unknown) {
      if (
        getApiErrorCode(e) ===
        'PAYMENT_EMAIL_REQUIRED'
      ) {
        setEmailModal(true);
      } else {
        setError(
          getUserErrorMessage(
            e,
            'We could not open the secure CareTake checkout. Please try again.',
          ),
        );
      }
    } finally {
      setPaying(false);
    }
  }

  async function submitPaymentEmail() {
    const clean = paymentEmail.trim();

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)
    ) {
      setError(
        'Enter a valid email address for your CareTake payment receipt.',
      );
      return;
    }

    await beginCareTakePayment(clean);
  }

  const currency =
    earnings?.currency ??
    settlement?.currency ??
    'UGX';

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['top']}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        <View>
          <Text style={styles.eyebrow}>
            YOUR MONEY
          </Text>
          <Text style={styles.title}>
            Earnings
          </Text>
          <Text style={styles.subtitle}>
            One-off care earnings and contract session payouts,
            calculated from confirmed finance records.
          </Text>
        </View>

        {error ? (
          <Text style={styles.error}>
            {error}
          </Text>
        ) : null}

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator
              color={theme.colors.primary}
            />
            <Text style={styles.helper}>
              Loading your earnings…
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.summary}>
              <Text style={styles.summaryLabel}>
                ONE-OFF NET EARNINGS
              </Text>
              <Text style={styles.amount}>
                {money(
                  earnings?.totals.netEarnings ?? 0,
                  currency,
                )}
              </Text>
              <Text style={styles.summaryBody}>
                Net earnings from one-off care paid directly by clients.
              </Text>

              <View style={styles.summaryStats}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>
                    {money(
                      earnings?.totals.grossEarnings ?? 0,
                      currency,
                    )}
                  </Text>
                  <Text style={styles.statLabel}>
                    Gross earned
                  </Text>
                </View>

                <View style={styles.statDivider} />

                <View style={styles.stat}>
                  <Text style={styles.statValue}>
                    {earnings?.completedJobCount ?? 0}
                  </Text>
                  <Text style={styles.statLabel}>
                    Completed jobs
                  </Text>
                </View>
              </View>
            </View>

            {/* CONTRACT_SESSION_PAYOUTS_V1 */}
            <View>
              <Text
                style={
                  styles.sectionEyebrow
                }
              >
                CONTRACT CARE
              </Text>

              <Text
                style={
                  styles.sectionTitle
                }
              >
                Contract earnings
              </Text>
            </View>

            <View
              style={
                styles.summary
              }
            >
              <Text
                style={
                  styles.summaryLabel
                }
              >
                NET CONTRACT EARNINGS
              </Text>

              <Text
                style={
                  styles.amount
                }
              >
                {money(
                  contractPayouts
                    ?.totals
                    .netPayoutAmount ??
                    0,

                  contractPayouts
                    ?.currency ??
                    currency,
                )}
              </Text>

              <Text
                style={
                  styles.summaryBody
                }
              >
                CareTake receives the client contract payment and automatically withholds its fee before your payout.
              </Text>

              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push(
                    '/(caretaker)/payout-method' as any,
                  )
                }
                style={
                  styles.payoutMethodButton
                }
              >
                <Text
                  style={
                    styles.payoutMethodButtonText
                  }
                >
                  Manage payout method
                </Text>
              </Pressable>

              <View
                style={
                  styles.summaryStats
                }
              >
                <View
                  style={
                    styles.stat
                  }
                >
                  <Text
                    style={
                      styles.statValue
                    }
                  >
                    {money(
                      contractPayouts
                        ?.totals
                        .pendingPayoutAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.statLabel
                    }
                  >
                    Earned / processing
                  </Text>
                </View>

                <View
                  style={
                    styles.statDivider
                  }
                />

                <View
                  style={
                    styles.stat
                  }
                >
                  <Text
                    style={
                      styles.statValue
                    }
                  >
                    {money(
                      contractPayouts
                        ?.totals
                        .paidAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>

                  <Text
                    style={
                      styles.statLabel
                    }
                  >
                    Paid out
                  </Text>
                </View>
              </View>
            </View>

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
                Contract breakdown
              </Text>

              <View
                style={
                  styles.breakdown
                }
              >
                <View
                  style={
                    styles.line
                  }
                >
                  <Text
                    style={
                      styles.lineLabel
                    }
                  >
                    Base care
                  </Text>

                  <Text
                    style={
                      styles.lineValue
                    }
                  >
                    {money(
                      contractPayouts
                        ?.totals
                        .baseGrossAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>
                </View>

                <View
                  style={
                    styles.line
                  }
                >
                  <Text
                    style={
                      styles.lineLabel
                    }
                  >
                    Paid overtime
                  </Text>

                  <Text
                    style={
                      styles.lineValue
                    }
                  >
                    {money(
                      contractPayouts
                        ?.totals
                        .overtimeGrossAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>
                </View>

                <View
                  style={
                    styles.line
                  }
                >
                  <Text
                    style={
                      styles.lineLabel
                    }
                  >
                    Gross earned
                  </Text>

                  <Text
                    style={
                      styles.lineValue
                    }
                  >
                    {money(
                      contractPayouts
                        ?.totals
                        .grossAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>
                </View>

                <View
                  style={
                    styles.line
                  }
                >
                  <Text
                    style={
                      styles.lineLabel
                    }
                  >
                    CareTake fee withheld
                  </Text>

                  <Text
                    style={
                      styles.feeValue
                    }
                  >
                    -{money(
                      contractPayouts
                        ?.totals
                        .caretakeFeeAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>
                </View>

                <View
                  style={
                    styles.totalLine
                  }
                >
                  <Text
                    style={
                      styles.totalLabel
                    }
                  >
                    Net payout
                  </Text>

                  <Text
                    style={
                      styles.totalValue
                    }
                  >
                    {money(
                      contractPayouts
                        ?.totals
                        .netPayoutAmount ??
                        0,

                      contractPayouts
                        ?.currency ??
                        currency,
                    )}
                  </Text>
                </View>
              </View>
            </View>

            <View>
              <Text
                style={
                  styles.sectionEyebrow
                }
              >
                CONTRACT HISTORY
              </Text>

              <Text
                style={
                  styles.sectionTitle
                }
              >
                Completed sessions
              </Text>
            </View>

            {!contractPayouts
              ?.payouts
              .length ? (
              <View
                style={
                  styles.card
                }
              >
                <Text
                  style={
                    styles.helper
                  }
                >
                  Completed contract sessions will appear here after their earnings are reconciled.
                </Text>
              </View>
            ) : (
              contractPayouts
                .payouts
                .map(
                  payout => {
                    const expanded =
                      expandedContractId ===
                      payout.id;

                    return (
                      <Pressable
                        key={
                          payout.id
                        }
                        onPress={() =>
                          setExpandedContractId(
                            expanded
                              ? null
                              : payout.id,
                          )
                        }
                        style={
                          styles.jobCard
                        }
                      >
                        <View
                          style={
                            styles.jobHeader
                          }
                        >
                          <View
                            style={
                              styles.jobHeaderCopy
                            }
                          >
                            <Text
                              style={
                                styles.jobService
                              }
                            >
                              {serviceLabel(
                                payout
                                  .contract
                                  .serviceType,
                              )}
                            </Text>

                            <Text
                              style={
                                styles.jobMeta
                              }
                            >
                              {payout
                                .contract
                                .publicCode}
                              {' · '}
                              {contractPayoutDate(
                                payout,
                              )}
                              {payout
                                .session
                                .isReliefCaretaker
                                ? ' · Relief session'
                                : ''}
                            </Text>
                          </View>

                          <Text
                            style={
                              styles.jobNet
                            }
                          >
                            {money(
                              payout.netPayoutAmount,
                              payout.currency,
                            )}
                          </Text>
                        </View>

                        <View
                          style={
                            styles.statusRow
                          }
                        >
                          <Text
                            style={
                              styles.statusText
                            }
                          >
                            {contractPayoutStatusLabel(
                              payout,
                            )}
                          </Text>

                          <Text
                            style={
                              styles.expandText
                            }
                          >
                            {expanded
                              ? 'Hide details'
                              : 'View details'}
                          </Text>
                        </View>

                        {expanded ? (
                          <View
                            style={
                              styles.breakdown
                            }
                          >
                            <View
                              style={
                                styles.line
                              }
                            >
                              <Text
                                style={
                                  styles.lineLabel
                                }
                              >
                                Base session earning
                              </Text>

                              <Text
                                style={
                                  styles.lineValue
                                }
                              >
                                {money(
                                  payout.baseGrossAmount,
                                  payout.currency,
                                )}
                              </Text>
                            </View>

                            {payout.overtimeGrossAmount >
                            0 ? (
                              <View
                                style={
                                  styles.line
                                }
                              >
                                <Text
                                  style={
                                    styles.lineLabel
                                  }
                                >
                                  Paid overtime
                                </Text>

                                <Text
                                  style={
                                    styles.lineValue
                                  }
                                >
                                  {money(
                                    payout.overtimeGrossAmount,
                                    payout.currency,
                                  )}
                                </Text>
                              </View>
                            ) : null}

                            <View
                              style={
                                styles.line
                              }
                            >
                              <Text
                                style={
                                  styles.lineLabel
                                }
                              >
                                Gross earned
                              </Text>

                              <Text
                                style={
                                  styles.lineValue
                                }
                              >
                                {money(
                                  payout.grossAmount,
                                  payout.currency,
                                )}
                              </Text>
                            </View>

                            <View
                              style={
                                styles.line
                              }
                            >
                              <Text
                                style={
                                  styles.lineLabel
                                }
                              >
                                CareTake fee ({
                                  payout.caretakeFeePercent
                                }%)
                              </Text>

                              <Text
                                style={
                                  styles.feeValue
                                }
                              >
                                -{money(
                                  payout.caretakeFeeAmount,
                                  payout.currency,
                                )}
                              </Text>
                            </View>

                            <View
                              style={
                                styles.totalLine
                              }
                            >
                              <Text
                                style={
                                  styles.totalLabel
                                }
                              >
                                Net payout
                              </Text>

                              <Text
                                style={
                                  styles.totalValue
                                }
                              >
                                {money(
                                  payout.netPayoutAmount,
                                  payout.currency,
                                )}
                              </Text>
                            </View>

                            {payout.status ===
                              'HELD' &&
                            payout.holdReason ? (
                              <Text
                                style={
                                  styles.warning
                                }
                              >
                                Hold reason: {
                                  payout.holdReason
                                }
                              </Text>
                            ) : null}

                            {payout.status ===
                              'FAILED' &&
                            payout.failureReason ? (
                              <Text
                                style={
                                  styles.warning
                                }
                              >
                                Payout issue: {
                                  payout.failureReason
                                }
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  },
                )
            )}

            <View
              style={[
                styles.feeCard,
                settlement?.matchingRestricted &&
                  styles.feeCardRestricted,
              ]}
            >
              <Text style={styles.cardTitle}>
                One-off CareTake fees
              </Text>
              <Text style={styles.feeAmount}>
                {money(
                  settlement?.outstandingAmount ?? 0,
                  settlement?.currency ?? currency,
                )}
              </Text>
              <Text style={styles.helper}>
                Outstanding commission from one-off care paid directly to you.
                Contract fees are withheld by CareTake automatically.
              </Text>

              {(settlement?.overdueAmount ?? 0) > 0 ? (
                <Text style={styles.warning}>
                  {money(
                    settlement?.overdueAmount ?? 0,
                    settlement?.currency ?? currency,
                  )}{' '}
                  is overdue.
                </Text>
              ) : null}

              {settlement?.matchingRestricted ? (
                <Text style={styles.warning}>
                  New care requests are paused until overdue
                  CareTake fees are settled. Active Care,
                  Earnings and Account remain available.
                </Text>
              ) : null}

              {activeCommissionPayment?.status ===
              'PENDING_VERIFICATION' ? (
                <View
                  style={
                    styles.settledPill
                  }
                >
                  <Text
                    style={
                      styles.settledText
                    }
                  >
                    Payment received · verifying with Flutterwave
                  </Text>
                </View>
              ) : (settlement?.outstandingAmount ?? 0) > 0 ? (
                <Pressable
                  disabled={paying}
                  onPress={() =>
                    setEmailModal(
                      true,
                    )
                  }
                  style={[
                    styles.primary,
                    paying && styles.disabled,
                  ]}
                >
                  <Text style={styles.primaryText}>
                    {activeCommissionPayment?.status ===
                      'PENDING'
                      ? 'Resume CareTake Payment'
                      : 'Review & Pay'}
                  </Text>
                </Pressable>
              ) : (
                <View style={styles.settledPill}>
                  <Text style={styles.settledText}>
                    ✓ Fees are up to date
                  </Text>
                </View>
              )}
            </View>

            <View>
              <Text style={styles.sectionEyebrow}>
                HISTORY
              </Text>
              <Text style={styles.sectionTitle}>
                One-off care history
              </Text>
            </View>

            {!earnings?.jobs.length ? (
              <View style={styles.card}>
                <Text style={styles.helper}>
                  Completed one-off care jobs will appear here after
                  you confirm receiving the client's payment.
                </Text>
              </View>
            ) : (
              earnings.jobs.map(job => {
                const expanded =
                  expandedId === job.paymentId;

                return (
                  <Pressable
                    key={job.paymentId}
                    onPress={() =>
                      setExpandedId(
                        expanded
                          ? null
                          : job.paymentId,
                      )
                    }
                    style={styles.jobCard}
                  >
                    <View style={styles.jobHeader}>
                      <View style={styles.jobHeaderCopy}>
                        <Text style={styles.jobService}>
                          {serviceLabel(job.serviceType)}
                        </Text>
                        <Text style={styles.jobMeta}>
                          {job.bookingPublicCode ??
                            'Care session'}{' '}
                          · {jobDate(job)}
                        </Text>
                      </View>

                      <Text style={styles.jobNet}>
                        {money(
                          job.netEarnings,
                          job.currency,
                        )}
                      </Text>
                    </View>

                    <View style={styles.statusRow}>
                      <Text style={styles.statusText}>
                        {paymentStatusLabel(job)}
                      </Text>
                      <Text style={styles.expandText}>
                        {expanded
                          ? 'Hide details'
                          : 'View details'}
                      </Text>
                    </View>

                    {expanded ? (
                      <View style={styles.breakdown}>
                        <View style={styles.line}>
                          <Text style={styles.lineLabel}>
                            Care earnings
                          </Text>
                          <Text style={styles.lineValue}>
                            {money(
                              job.careEarnings,
                              job.currency,
                            )}
                          </Text>
                        </View>

                        <View style={styles.line}>
                          <Text style={styles.lineLabel}>
                            Transport allowance
                          </Text>
                          <Text style={styles.lineValue}>
                            {money(
                              job.transportAllowance,
                              job.currency,
                            )}
                          </Text>
                        </View>

                        <View style={styles.line}>
                          <Text style={styles.lineLabel}>
                            Gross earned
                          </Text>
                          <Text style={styles.lineValue}>
                            {money(
                              job.grossEarnings,
                              job.currency,
                            )}
                          </Text>
                        </View>

                        <View style={styles.line}>
                          <Text style={styles.lineLabel}>
                            CareTake fee
                          </Text>
                          <Text style={styles.feeValue}>
                            -{money(
                              job.caretakeFee,
                              job.currency,
                            )}
                          </Text>
                        </View>

                        <View style={styles.totalLine}>
                          <Text style={styles.totalLabel}>
                            Net earnings
                          </Text>
                          <Text style={styles.totalValue}>
                            {money(
                              job.netEarnings,
                              job.currency,
                            )}
                          </Text>
                        </View>

                        <Text style={styles.feeStatus}>
                          Fee status:{' '}
                          {job.feeStatus === 'SETTLED'
                            ? 'Settled'
                            : job.feeStatus === 'OVERDUE'
                              ? 'Overdue'
                              : 'Due'}
                          {job.caretakeFeeOutstanding > 0
                            ? ` · ${money(
                                job.caretakeFeeOutstanding,
                                job.currency,
                              )} outstanding`
                            : ''}
                        </Text>

                        {job.transportSubsidy > 0 ? (
                          <Text style={styles.note}>
                            Includes{' '}
                            {money(
                              job.transportSubsidy,
                              job.currency,
                            )}{' '}
                            CareTake-funded transport subsidy.
                            Transport subsidy is not
                            commissionable.
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      <CareTakePaymentSheet
        visible={
          emailModal
        }
        title="Pay CareTake fees"
        subtitle="Settle your outstanding one-off care fees securely."
        amount={
          money(
            settlement?.outstandingAmount ??
              0,

            settlement?.currency ??
              currency,
          )
        }
        busy={
          paying
        }
        email={
          paymentEmail
        }
        onEmailChange={
          setPaymentEmail
        }
        onClose={() =>
          setEmailModal(
            false,
          )
        }
        onContinue={() => {
          const clean =
            paymentEmail.trim();

          if (
            clean &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
              clean,
            )
          ) {
            setError(
              'Enter a valid email address for your CareTake payment receipt.',
            );

            return;
          }

          void beginCareTakePayment(
            clean ||
              undefined,
          );
        }}
      />

      <CareTakePaymentSheet
        visible={
          showPaymentSuccess
        }
        success
        title=""
        subtitle=""
        amount=""
        successTitle="Payment successful"
        successBody="Your CareTake fee payment has been verified and your outstanding balance has been updated."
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 120,
    gap: 14,
  },
  eyebrow: {
    ...careTypography.label,
    color: theme.colors.primary,
  },
  title: {
    ...careTypography.headline,
    marginTop: 4,
    color: theme.colors.text,
  },
  subtitle: {
    ...careTypography.headline,
    marginTop: 6,
    color: theme.colors.textSecondary,
  },
  loading: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  error: {
    ...careTypography.body,
    padding: 12,
    borderRadius: 12,
    color: theme.colors.danger,
    backgroundColor: theme.colors.dangerSoft,
  },
  helper: {
    ...careTypography.caption,
    color: theme.colors.textSecondary,
  },
  summary: {
    padding: 20,
    borderRadius: 22,
    gap: 8,
    backgroundColor: theme.colors.primarySoft,
  },
  summaryLabel: {
    ...careTypography.label,
    color: theme.colors.primaryDark,
  },
  amount: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  summaryBody: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
  },
  payoutMethodButton: {
    minHeight: 46,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },

  payoutMethodButtonText: {
    ...careTypography.button,
    color: theme.colors.primary,
  },

  summaryStats: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
  },
  stat: {
    flex: 1,
  },
  statDivider: {
    width: 1,
    backgroundColor: theme.colors.border,
  },
  statValue: {
    ...careTypography.body,
    color: theme.colors.text,
  },
  statLabel: {
    ...careTypography.label,
    marginTop: 3,
    color: theme.colors.textSecondary,
  },
  feeCard: {
    padding: 18,
    borderRadius: 20,
    gap: 10,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  feeCardRestricted: {
    borderColor: theme.colors.warning,
  },
  card: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardTitle: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  feeAmount: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  warning: {
    ...careTypography.body,
    color: theme.colors.warning,
  },
  primary: {
    minHeight: 50,
    paddingHorizontal: 16,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  primaryText: {
    ...careTypography.button,
    color: '#FFFFFF',
  },
  disabled: {
    opacity: 0.55,
  },
  settledPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.colors.successSoft,
  },
  settledText: {
    ...careTypography.body,
    color: theme.colors.success,
  },
  sectionEyebrow: {
    ...careTypography.label,
    color: theme.colors.primary,
  },
  sectionTitle: {
    ...careTypography.headline,
    marginTop: 3,
    color: theme.colors.text,
  },
  jobCard: {
    padding: 16,
    borderRadius: 18,
    gap: 10,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  jobHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  jobHeaderCopy: {
    flex: 1,
  },
  jobService: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  jobMeta: {
    ...careTypography.caption,
    marginTop: 4,
    color: theme.colors.textSecondary,
  },
  jobNet: {
    ...careTypography.body,
    color: theme.colors.primary,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusText: {
    ...careTypography.label,
    flex: 1,
    color: theme.colors.textSecondary,
  },
  expandText: {
    ...careTypography.body,
    color: theme.colors.primary,
  },
  breakdown: {
    paddingTop: 10,
    gap: 9,
    borderTopWidth: 1,
    borderTopColor: theme.colors.divider,
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  lineLabel: {
    ...careTypography.label,
    flex: 1,
    color: theme.colors.textSecondary,
  },
  lineValue: {
    ...careTypography.body,
    color: theme.colors.text,
  },
  feeValue: {
    ...careTypography.body,
    color: theme.colors.danger,
  },
  totalLine: {
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.divider,
  },
  totalLabel: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  totalValue: {
    ...careTypography.headline,
    color: theme.colors.primary,
  },
  feeStatus: {
    ...careTypography.label,
    color: theme.colors.textSecondary,
  },
  note: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
  },
  modalBackdrop: {
    flex: 1,
    padding: 22,
    justifyContent: 'center',
    backgroundColor: 'rgba(21,21,33,0.35)',
  },
  modalCard: {
    padding: 20,
    borderRadius: 24,
    gap: 14,
    backgroundColor: theme.colors.surface,
  },
  modalTitle: {
    ...careTypography.headline,
    color: theme.colors.text,
  },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 14,
    color: theme.colors.text,
    backgroundColor: theme.colors.background,
  },
  secondary: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    ...careTypography.button,
    color: theme.colors.primary,
  },
});
