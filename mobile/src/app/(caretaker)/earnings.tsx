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
import { useFocusEffect } from 'expo-router';

import { mobileTheme as theme } from '@/design';
import {
  getCaretakerEarnings,
  getSettlementStatus,
  initiateCommissionPayment,
  type CaretakerEarningsData,
  type CaretakerEarningsJob,
} from '@/lib/finance-api';
import {
  getApiErrorCode,
  getUserErrorMessage,
} from '@/lib/user-error';

type SettlementStatus = {
  currency: string;
  outstandingAmount: number;
  overdueAmount: number;
  thresholdAmount: number;
  settlementDeadlineDays: number;
  gracePeriodDays: number;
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

export default function CareTakerEarningsScreen() {
  const [earnings, setEarnings] =
    useState<CaretakerEarningsData | null>(null);
  const [settlement, setSettlement] =
    useState<SettlementStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentEmail, setPaymentEmail] = useState('');
  const [emailModal, setEmailModal] = useState(false);
  const [expandedId, setExpandedId] =
    useState<string | null>(null);
  const [error, setError] = useState('');
  const checkoutOpenedRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setError('');
      const [earningsResponse, settlementResponse] =
        await Promise.all([
          getCaretakerEarnings(),
          getSettlementStatus(),
        ]);

      setEarnings(earningsResponse.data);
      setSettlement(settlementResponse.data);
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

  async function beginCareTakePayment(email?: string) {
    if (paying) return;
    setPaying(true);
    setError('');

    try {
      const response =
        await initiateCommissionPayment(email);
      const url = response.data.checkoutUrl;

      if (
        !url ||
        !(await Linking.canOpenURL(url))
      ) {
        setError(
          'The Mobile Money checkout is unavailable right now. Please try again.',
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
            'We could not open the Mobile Money checkout. Please try again.',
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
        'Enter a valid email address for your Mobile Money payment receipt.',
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
            Completed care earnings and CareTake commission,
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
                NET EARNINGS
              </Text>
              <Text style={styles.amount}>
                {money(
                  earnings?.totals.netEarnings ?? 0,
                  currency,
                )}
              </Text>
              <Text style={styles.summaryBody}>
                Gross care earnings after CareTake commission.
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

            <View
              style={[
                styles.feeCard,
                settlement?.matchingRestricted &&
                  styles.feeCardRestricted,
              ]}
            >
              <Text style={styles.cardTitle}>
                CareTake fees
              </Text>
              <Text style={styles.feeAmount}>
                {money(
                  settlement?.outstandingAmount ?? 0,
                  settlement?.currency ?? currency,
                )}
              </Text>
              <Text style={styles.helper}>
                Outstanding CareTake commission from
                confirmed care earnings.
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

              {(settlement?.outstandingAmount ?? 0) > 0 ? (
                <Pressable
                  disabled={paying}
                  onPress={() =>
                    void beginCareTakePayment()
                  }
                  style={[
                    styles.primary,
                    paying && styles.disabled,
                  ]}
                >
                  {paying ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryText}>
                      Pay CareTake Fees
                    </Text>
                  )}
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
                Recent jobs
              </Text>
            </View>

            {!earnings?.jobs.length ? (
              <View style={styles.card}>
                <Text style={styles.helper}>
                  Completed care jobs will appear here after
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

      <Modal
        visible={emailModal}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setEmailModal(false)
        }
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Payment receipt email
            </Text>
            <Text style={styles.helper}>
              The payment provider requires an email address for this
              Mobile Money transaction. This does not change
              your CareTake account email.
            </Text>

            <TextInput
              value={paymentEmail}
              onChangeText={setPaymentEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="name@example.com"
              placeholderTextColor={
                theme.colors.textSecondary
              }
              style={styles.input}
            />

            <Pressable
              disabled={paying}
              onPress={() =>
                void submitPaymentEmail()
              }
              style={[
                styles.primary,
                paying && styles.disabled,
              ]}
            >
              {paying ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryText}>
                  Continue to Mobile Money
                </Text>
              )}
            </Pressable>

            <Pressable
              disabled={paying}
              onPress={() =>
                setEmailModal(false)
              }
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>
                Not Now
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
