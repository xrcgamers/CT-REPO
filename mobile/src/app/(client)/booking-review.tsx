import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useBookingDraft } from '@/context/booking-draft-context';
import {
  confirmBooking,
  createBooking,
  retryBookingMatching,
  type CreatedBooking,
} from '@/lib/booking-api';
import {
  sendPhoneVerificationRequest,
  verifyPhoneRequest,
} from '@/lib/api';
import { theme } from '@/lib/theme';

function normalizeUgandanPhone(value: string): string | null {
  const phone = value
    .trim()
    .replace(/[\s()-]/g, '');

  if (/^07\d{8}$/.test(phone)) {
    return `+256${phone.slice(1)}`;
  }

  if (/^\+2567\d{8}$/.test(phone)) {
    return phone;
  }

  return null;
}

export default function BookingReviewScreen() {
  const {
    session,
    updateProfile,
  } = useAuth();

  const { draft, resetDraft } = useBookingDraft();

  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [retryingMatching, setRetryingMatching] =
    useState(false);
  const [quotedBooking, setQuotedBooking] =
    useState<CreatedBooking | null>(null);
  const [createdBooking, setCreatedBooking] =
    useState<CreatedBooking | null>(null);
  const [remainingSeconds, setRemainingSeconds] =
    useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [phoneModalVisible, setPhoneModalVisible] =
    useState(false);
  const [phone, setPhone] = useState('');
  const [verificationCode, setVerificationCode] =
    useState('');
  const [verificationStep, setVerificationStep] =
    useState<'PHONE' | 'CODE'>('PHONE');
  const [phoneActionBusy, setPhoneActionBusy] =
    useState(false);
  const [phoneError, setPhoneError] =
    useState<string | null>(null);

  const complete =
    !!draft.serviceType &&
    !!draft.bookingMode &&
    !!draft.serviceLocationId &&
    Number.isInteger(draft.requestedDurationHours);

  useEffect(() => {
    if (!quotedBooking?.quoteExpiresAt) {
      setRemainingSeconds(null);
      return;
    }

    const update = () => {
      const expiresAt =
        new Date(quotedBooking.quoteExpiresAt!).getTime();

      const seconds =
        Math.max(
          0,
          Math.ceil(
            (expiresAt - Date.now()) / 1000,
          ),
        );

      setRemainingSeconds(seconds);
    };

    update();

    const timer = setInterval(
      update,
      1000,
    );

    return () => clearInterval(timer);
  }, [quotedBooking?.quoteExpiresAt]);

  const quoteExpired =
    remainingSeconds !== null &&
    remainingSeconds <= 0;

  const pricing =
    quotedBooking?.pricingSnapshot ?? null;

  const careAmount = useMemo(() => {
    if (!pricing) return 0;

    return (
      pricing.baseAmount +
      pricing.adjustmentsAmount
    );
  }, [pricing]);

  function validateBookingBeforeSubmit() {
    if (!complete) {
      return false;
    }

    if (
      draft.bookingMode !== 'NOW' &&
      !draft.requestedStartAt
    ) {
      setError(
        'Choose a start date and time before submitting this booking.',
      );
      return false;
    }

    return true;
  }

  async function performBookingSubmit(
    accessToken: string,
  ) {
    if (
      submitting ||
      quotedBooking ||
      createdBooking
    ) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response =
        await createBooking(
          accessToken,
          {
            serviceType:
              draft.serviceType!,
            bookingMode:
              draft.bookingMode!,
            careRecipientId:
              draft.careRecipientId,
            serviceLocationId:
              draft.serviceLocationId!,
            preferredCaretakerId:
              draft.preferredCaretakerId,
            requestedStartAt:
              draft.requestedStartAt,
            requestedDurationHours:
              draft.requestedDurationHours,
            activityNames:
              draft.activityNames.length
                ? draft.activityNames
                : undefined,
            notes:
              draft.notes || undefined,
          },
        );

      const booking =
        response.data.booking;

      /*
       * The booking now exists on the server. Store it immediately.
       * From this point this screen must NEVER call createBooking()
       * again for this review instance.
       */
      setCreatedBooking(booking);

      if (
        booking.status !==
        'AWAITING_CLIENT_CONFIRMATION'
      ) {
        setError(
          (
            response.data.matching as {
              reason?: string;
            } | undefined
          )?.reason ===
            'NO_ELIGIBLE_CANDIDATES'
            ? 'No available caretaker could be matched right now. Your booking has already been created and will not be submitted again.'
            : response.message ||
                'Your booking was created and matching is still in progress. It will not be submitted again.',
        );
        return;
      }

      if (
        !booking.pricingSnapshot ||
        !booking.quoteExpiresAt
      ) {
        setError(
          'Caretake matched a caretaker but the price quote is incomplete. Please try again.',
        );
        return;
      }

      setQuotedBooking(booking);
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not prepare your booking quote.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submit() {
    if (
      !session?.accessToken ||
      submitting ||
      quotedBooking ||
      createdBooking
    ) {
      return;
    }

    setError(null);

    if (!validateBookingBeforeSubmit()) {
      return;
    }

    const phoneVerified =
      Boolean(
        (
          session.user as {
            phoneVerified?: boolean;
          }
        ).phoneVerified,
      );

    if (
      !session.user.phone ||
      !phoneVerified
    ) {
      setPhone(
        session.user.phone ?? '',
      );
      setVerificationCode('');
      setVerificationStep('PHONE');
      setPhoneError(null);
      setPhoneModalVisible(true);
      return;
    }

    await performBookingSubmit(
      session.accessToken,
    );
  }

  async function savePhoneAndSendCode() {
    if (
      phoneActionBusy ||
      !session?.accessToken
    ) {
      return;
    }

    const normalized =
      normalizeUgandanPhone(phone);

    if (!normalized) {
      setPhoneError(
        'Enter a Uganda phone number as 07XXXXXXXX or +2567XXXXXXXX.',
      );
      return;
    }

    setPhoneActionBusy(true);
    setPhoneError(null);

    try {
      if (
        normalized !==
        session.user.phone
      ) {
        await updateProfile({
          phone: normalized,
        });
      }

      await sendPhoneVerificationRequest(
        session.accessToken,
      );

      setPhone(normalized);
      setVerificationCode('');
      setVerificationStep('CODE');
    } catch (e: any) {
      setPhoneError(
        e?.message ||
          'We could not send the verification code.',
      );
    } finally {
      setPhoneActionBusy(false);
    }
  }

  async function verifyPhoneAndContinue() {
    if (
      phoneActionBusy ||
      !session?.accessToken
    ) {
      return;
    }

    const normalized =
      normalizeUgandanPhone(phone);

    if (!normalized) {
      setVerificationStep('PHONE');
      setPhoneError(
        'Enter a valid Uganda phone number first.',
      );
      return;
    }

    const code =
      verificationCode.trim();

    if (!/^\d{6}$/.test(code)) {
      setPhoneError(
        'Enter the 6-digit verification code.',
      );
      return;
    }

    setPhoneActionBusy(true);
    setPhoneError(null);

    try {
      await verifyPhoneRequest(
        session.accessToken,
        code,
      );

      /*
       * The phone is unchanged, so the backend
       * preserves phoneVerified=true and returns
       * the fresh user. updateProfile then updates
       * the in-memory/stored mobile session.
       */
      await updateProfile({
        phone: normalized,
      });

      setPhoneModalVisible(false);
      setPhone('');
      setVerificationCode('');
      setVerificationStep('PHONE');

      await performBookingSubmit(
        session.accessToken,
      );
    } catch (e: any) {
      setPhoneError(
        e?.message ||
          'We could not verify this phone number.',
      );
    } finally {
      setPhoneActionBusy(false);
    }
  }

  async function resendVerificationCode() {
    if (
      phoneActionBusy ||
      !session?.accessToken
    ) {
      return;
    }

    setPhoneActionBusy(true);
    setPhoneError(null);

    try {
      await sendPhoneVerificationRequest(
        session.accessToken,
      );

      setVerificationCode('');
    } catch (e: any) {
      setPhoneError(
        e?.message ||
          'We could not resend the verification code.',
      );
    } finally {
      setPhoneActionBusy(false);
    }
  }

  async function retryExistingBookingMatching() {
    if (
      !createdBooking ||
      !session?.accessToken ||
      retryingMatching ||
      createdBooking.status !== 'MATCHING'
    ) {
      return;
    }

    setRetryingMatching(true);
    setError(null);

    try {
      const response =
        await retryBookingMatching(
          session.accessToken,
          createdBooking.id,
        );

      const refreshed =
        response?.data?.booking as
          | CreatedBooking
          | undefined;

      if (!refreshed) {
        setError(
          response?.message ||
            'Matching was retried, but the booking could not be refreshed.',
        );
        return;
      }

      setCreatedBooking(refreshed);

      if (
        refreshed.status ===
        'AWAITING_CLIENT_CONFIRMATION'
      ) {
        if (
          !refreshed.pricingSnapshot ||
          !refreshed.quoteExpiresAt
        ) {
          setError(
            'Caretake matched a caretaker but the price quote is incomplete.',
          );
          return;
        }

        setQuotedBooking(refreshed);
        return;
      }

      setError(
        (
          response?.data?.matching as {
            reason?: string;
          } | undefined
        )?.reason ===
          'NO_ELIGIBLE_CANDIDATES'
          ? 'No available caretaker could be matched yet. This existing booking was retried; no new booking was created.'
          : response?.message ||
              'Caretake is still looking for an eligible caretaker.',
      );
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not retry matching for this booking.',
      );
    } finally {
      setRetryingMatching(false);
    }
  }

  async function confirm() {
    if (
      !quotedBooking ||
      !session?.accessToken ||
      confirming ||
      quoteExpired
    ) {
      return;
    }

    setConfirming(true);
    setError(null);

    try {
      await confirmBooking(
        session.accessToken,
        quotedBooking.id,
      );

      const bookingId =
        quotedBooking.id;

      resetDraft();

      router.replace({
        pathname:
          '/(client)/booking-success',
        params: {
          bookingId,
        },
      });
    } catch (e: any) {
      setError(
        e?.message ||
          'We could not confirm this booking.',
      );
    } finally {
      setConfirming(false);
    }
  }

  const timing =
    draft.bookingMode === 'NOW'
      ? 'Now'
      : draft.requestedStartAt
        ? new Date(
            draft.requestedStartAt,
          ).toLocaleString()
        : 'Missing';

  return (
    <>
      {quotedBooking && pricing ? (
        <SafeAreaView style={styles.safe}>
          <ScrollView
            contentContainerStyle={styles.screen}
          >
            <Text style={styles.step}>
              FINAL STEP
            </Text>

            <Text style={styles.title}>
              Confirm your booking
            </Text>

            <Text style={styles.body}>
              We found a suitable caretaker.
              Review the estimated cost before
              the caretaker is alerted.
            </Text>

            <View style={styles.priceCard}>
              <View style={styles.priceHeader}>
                <Text style={styles.priceEyebrow}>
                  ESTIMATED BOOKING COST
                </Text>

                <Text style={styles.totalAmount}>
                  {formatMoney(
                    pricing.finalAmount,
                    pricing.currency,
                  )}
                </Text>
              </View>

              <View style={styles.priceRows}>
                <PriceRow
                  label="Care"
                  value={formatMoney(
                    careAmount,
                    pricing.currency,
                  )}
                />

                <PriceRow
                  label="Caretaker transport"
                  value={formatMoney(
                    pricing.transportAmount,
                    pricing.currency,
                  )}
                />

                <View style={styles.totalDivider} />

                <PriceRow
                  label="Estimated total"
                  value={formatMoney(
                    pricing.finalAmount,
                    pricing.currency,
                  )}
                  strong
                />
              </View>
            </View>

            <View style={styles.detailCard}>
              <Row
                label="Service"
                value={
                  draft.serviceType?.replaceAll(
                    '_',
                    ' ',
                  ) || '—'
                }
              />

              <Row
                label="Start"
                value={timing}
              />

              <Row
                label="Duration"
                value={`${draft.requestedDurationHours} hour${
                  draft.requestedDurationHours === 1
                    ? ''
                    : 's'
                }`}
                last
              />
            </View>

            <View
              style={[
                styles.quoteBox,
                quoteExpired &&
                  styles.quoteExpiredBox,
              ]}
            >
              <Text
                style={[
                  styles.quoteLabel,
                  quoteExpired &&
                    styles.quoteExpiredText,
                ]}
              >
                {quoteExpired
                  ? 'Quote expired'
                  : 'Quote reserved for'}
              </Text>

              <Text
                style={[
                  styles.quoteTime,
                  quoteExpired &&
                    styles.quoteExpiredText,
                ]}
              >
                {quoteExpired
                  ? 'Please create a new quote'
                  : formatCountdown(
                      remainingSeconds,
                    )}
              </Text>
            </View>

            <Text style={styles.disclaimer}>
              The care estimate is based on the
              hours you selected. The transport
              amount shown here is the quoted
              caretaker journey charge and will
              not silently increase after you
              confirm.
            </Text>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.error}>
                  {error}
                </Text>
              </View>
            ) : null}

            <Pressable
              disabled={
                confirming ||
                quoteExpired
              }
              onPress={confirm}
              style={[
                styles.primary,
                (confirming ||
                  quoteExpired) &&
                  styles.disabled,
              ]}
            >
              {confirming ? (
                <ActivityIndicator
                  color={
                    theme.colors.midnight
                  }
                />
              ) : (
                <Text
                  style={styles.primaryText}
                >
                  Confirm booking
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      ) : (
        <SafeAreaView style={styles.safe}>
          <ScrollView
            contentContainerStyle={styles.screen}
          >
            {!submitting && !createdBooking ? (
              <Pressable
                onPress={() =>
                  router.replace(
                    '/(client)/booking-details',
                  )
                }
                style={styles.back}
              >
                <Text style={styles.backText}>
                  ‹ Back
                </Text>
              </Pressable>
            ) : null}

            <Text style={styles.step}>
              STEP 5 OF 6
            </Text>

            <Text style={styles.title}>
              Review booking
            </Text>

            <Text style={styles.body}>
              Check your request. Caretake will
              then find a suitable caretaker and
              calculate the transport fee before
              you confirm.
            </Text>

            <View style={styles.detailCard}>
              <Row
                label="Service"
                value={
                  draft.serviceType?.replaceAll(
                    '_',
                    ' ',
                  ) || '—'
                }
              />

              <Row
                label="Booking type"
                value={
                  draft.bookingMode || '—'
                }
              />

              <Row
                label="Start"
                value={timing}
              />

              <Row
                label="Duration"
                value={`${draft.requestedDurationHours} hour${
                  draft.requestedDurationHours === 1
                    ? ''
                    : 's'
                }`}
              />

              <Row
                label="Who needs care?"
                value={
                  draft.careRecipientId
                    ? 'Selected'
                    : 'Not specified'
                }
              />

              <Row
                label="Service location"
                value={
                  draft.serviceLocationId
                    ? 'Selected'
                    : 'Missing'
                }
              />

              <Row
                label="Activities"
                value={
                  draft.activityNames.length
                    ? `${draft.activityNames.length} added`
                    : 'None'
                }
                last={!draft.notes}
              />

              {draft.notes ? (
                <Row
                  label="Notes"
                  value={draft.notes}
                  last
                />
              ) : null}
            </View>

            {createdBooking && !quotedBooking ? (
              <View style={styles.matchingBox}>
                <ActivityIndicator
                  color={theme.colors.primaryLight}
                />
                <View style={styles.matchingCopy}>
                  <Text style={styles.matchingTitle}>
                    Booking created
                  </Text>
                  <Text style={styles.matchingText}>
                    {createdBooking.status === 'MATCHING'
                      ? 'Caretake is looking for an eligible caretaker. This booking will not be submitted again.'
                      : `Current status: ${createdBooking.status.replaceAll('_', ' ')}.`}
                  </Text>
                </View>
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.error}>
                  {error}
                </Text>
              </View>
            ) : null}

            <Pressable
              disabled={
                !complete ||
                submitting ||
                !!createdBooking
              }
              onPress={submit}
              style={[
                styles.primary,
                (!complete ||
                  submitting ||
                  !!createdBooking) &&
                  styles.disabled,
              ]}
            >
              {submitting ? (
                <>
                  <ActivityIndicator
                    color={
                      theme.colors.midnight
                    }
                  />

                  <Text
                    style={[
                      styles.primaryText,
                      styles.loadingText,
                    ]}
                  >
                    Finding caretaker…
                  </Text>
                </>
              ) : createdBooking ? (
                <Text
                  style={styles.primaryText}
                >
                  Booking already submitted
                </Text>
              ) : (
                <Text
                  style={styles.primaryText}
                >
                  Find caretaker & calculate total
                </Text>
              )}
            </Pressable>

            {createdBooking?.status === 'MATCHING' ? (
              <Pressable
                disabled={retryingMatching}
                onPress={retryExistingBookingMatching}
                style={[
                  styles.modalSecondary,
                  retryingMatching &&
                    styles.disabled,
                ]}
              >
                {retryingMatching ? (
                  <ActivityIndicator
                    color={
                      theme.colors.primaryLight
                    }
                  />
                ) : (
                  <Text
                    style={styles.modalSecondaryText}
                  >
                    Retry matching this booking
                  </Text>
                )}
              </Pressable>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      )}

      <Modal
        visible={phoneModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!phoneActionBusy) {
            setPhoneModalVisible(false);
            setPhoneError(null);
          }
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />

            <Text style={styles.modalEyebrow}>
              PHONE VERIFICATION
            </Text>

            <Text style={styles.modalTitle}>
              {verificationStep === 'PHONE'
                ? session?.user.phone
                  ? 'Verify your phone number'
                  : 'Add your phone number'
                : 'Enter verification code'}
            </Text>

            <Text style={styles.modalBody}>
              {verificationStep === 'PHONE'
                ? 'Caretake requires a verified phone number before a booking can be submitted.'
                : `We sent a 6-digit code to ${phone}. In local development, read the code from the backend terminal.`}
            </Text>

            {verificationStep === 'PHONE' ? (
              <>
                <Text style={styles.modalLabel}>
                  Uganda phone number
                </Text>

                <TextInput
                  value={phone}
                  onChangeText={(value) => {
                    setPhone(value);
                    setPhoneError(null);
                  }}
                  placeholder="07XXXXXXXX"
                  placeholderTextColor={
                    theme.colors.muted
                  }
                  keyboardType="phone-pad"
                  autoFocus
                  autoCorrect={false}
                  editable={!phoneActionBusy}
                  style={styles.modalInput}
                />

                <Text style={styles.modalHint}>
                  Use 07XXXXXXXX or +2567XXXXXXXX.
                  Changing the number requires the new
                  number to be verified.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.modalLabel}>
                  6-digit verification code
                </Text>

                <TextInput
                  value={verificationCode}
                  onChangeText={(value) => {
                    setVerificationCode(
                      value
                        .replace(/\D/g, '')
                        .slice(0, 6),
                    );
                    setPhoneError(null);
                  }}
                  placeholder="000000"
                  placeholderTextColor={
                    theme.colors.muted
                  }
                  keyboardType="number-pad"
                  autoFocus
                  autoCorrect={false}
                  editable={!phoneActionBusy}
                  maxLength={6}
                  style={[
                    styles.modalInput,
                    styles.codeInput,
                  ]}
                />

                <Text style={styles.modalHint}>
                  The code expires after 10 minutes.
                </Text>
              </>
            )}

            {phoneError ? (
              <View style={styles.modalErrorBox}>
                <Text style={styles.error}>
                  {phoneError}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={
                verificationStep === 'PHONE'
                  ? savePhoneAndSendCode
                  : verifyPhoneAndContinue
              }
              disabled={phoneActionBusy}
              style={[
                styles.modalPrimary,
                phoneActionBusy &&
                  styles.disabled,
              ]}
            >
              {phoneActionBusy ? (
                <ActivityIndicator
                  color={
                    theme.colors.midnight
                  }
                />
              ) : (
                <Text
                  style={styles.primaryText}
                >
                  {verificationStep === 'PHONE'
                    ? 'Send verification code'
                    : 'Verify & continue'}
                </Text>
              )}
            </Pressable>

            {verificationStep === 'CODE' ? (
              <View style={styles.modalSecondaryRow}>
                <Pressable
                  disabled={phoneActionBusy}
                  onPress={resendVerificationCode}
                  style={styles.modalSecondary}
                >
                  <Text
                    style={styles.modalSecondaryText}
                  >
                    Resend code
                  </Text>
                </Pressable>

                <Pressable
                  disabled={phoneActionBusy}
                  onPress={() => {
                    setVerificationStep('PHONE');
                    setVerificationCode('');
                    setPhoneError(null);
                  }}
                  style={styles.modalSecondary}
                >
                  <Text
                    style={styles.modalSecondaryText}
                  >
                    Change number
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              disabled={phoneActionBusy}
              onPress={() => {
                setPhoneModalVisible(false);
                setPhoneError(null);
                setVerificationCode('');
                setVerificationStep('PHONE');
              }}
              style={styles.modalCancel}
            >
              <Text style={styles.modalCancelText}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Row({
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
        styles.row,
        last && styles.rowLast,
      ]}
    >
      <Text style={styles.rowLabel}>
        {label}
      </Text>

      <Text style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

function PriceRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.priceRow}>
      <Text
        style={[
          styles.priceLabel,
          strong &&
            styles.priceStrong,
        ]}
      >
        {label}
      </Text>

      <Text
        style={[
          styles.priceValue,
          strong &&
            styles.priceStrong,
        ]}
      >
        {value}
      </Text>
    </View>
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

function formatCountdown(
  seconds: number | null,
) {
  if (seconds === null) {
    return '—';
  }

  const minutes =
    Math.floor(seconds / 60);

  const remainder =
    seconds % 60;

  return `${String(
    minutes,
  ).padStart(2, '0')}:${String(
    remainder,
  ).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor:
      theme.colors.midnight,
  },

  screen: {
    flexGrow: 1,
    padding: 22,
    paddingBottom: 34,
  },

  back: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },

  backText: {
    color:
      theme.colors.primaryLight,
    fontSize: 15,
    fontWeight: '700',
  },

  step: {
    marginTop: 20,
    color:
      theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.7,
  },

  title: {
    marginTop: 9,
    color: theme.colors.white,
    fontSize: 29,
    fontWeight: '800',
  },

  body: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 21,
  },

  detailCard: {
    marginTop: 24,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  row: {
    minHeight: 62,
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor:
      theme.colors.border,
  },

  rowLast: {
    borderBottomWidth: 0,
  },

  rowLabel: {
    color: theme.colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },

  rowValue: {
    marginTop: 5,
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '700',
  },

  priceCard: {
    marginTop: 24,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  priceHeader: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor:
      theme.colors.border,
  },

  priceEyebrow: {
    color:
      theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  totalAmount: {
    marginTop: 8,
    color: theme.colors.white,
    fontSize: 31,
    fontWeight: '900',
  },

  priceRows: {
    padding: 18,
  },

  priceRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    gap: 16,
  },

  priceLabel: {
    flex: 1,
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: '700',
  },

  priceValue: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'right',
  },

  priceStrong: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '900',
  },

  totalDivider: {
    height: 1,
    marginVertical: 10,
    backgroundColor:
      theme.colors.border,
  },

  quoteBox: {
    marginTop: 16,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    backgroundColor:
      theme.colors.onyx,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    gap: 16,
  },

  quoteExpiredBox: {
    borderColor:
      'rgba(231,76,60,.45)',
    backgroundColor:
      'rgba(231,76,60,.08)',
  },

  quoteLabel: {
    color: theme.colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },

  quoteTime: {
    color:
      theme.colors.primaryLight,
    fontSize: 18,
    fontWeight: '900',
  },

  quoteExpiredText: {
    color: '#FF9C91',
  },

  disclaimer: {
    marginTop: 14,
    color: theme.colors.muted,
    fontSize: 11,
    lineHeight: 17,
  },

  matchingBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.onyx,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  matchingCopy: {
    flex: 1,
  },

  matchingTitle: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '900',
  },

  matchingText: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 11,
    lineHeight: 17,
  },

  errorBox: {
    marginTop: 16,
    padding: 13,
    borderRadius: 13,
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,.45)',
    backgroundColor:
      'rgba(231,76,60,.08)',
  },

  error: {
    color: '#FF9C91',
    fontSize: 12,
    lineHeight: 18,
  },

  primary: {
    marginTop: 22,
    minHeight: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primary,
    flexDirection: 'row',
    gap: 9,
    paddingHorizontal: 16,
  },

  disabled: {
    opacity: 0.45,
  },

  primaryText: {
    color:
      theme.colors.midnight,
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },

  loadingText: {
    fontSize: 14,
  },

  modalBackdrop: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    backgroundColor:
      'rgba(0,0,0,.72)',
  },

  modalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    borderRadius: 24,
    padding: 20,
    backgroundColor:
      theme.colors.onyx,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 18,
    backgroundColor:
      theme.colors.border,
  },

  modalEyebrow: {
    color:
      theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  modalTitle: {
    marginTop: 8,
    color: theme.colors.white,
    fontSize: 24,
    fontWeight: '900',
  },

  modalBody: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 20,
  },

  modalLabel: {
    marginTop: 20,
    color:
      theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },

  modalInput: {
    marginTop: 8,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
    backgroundColor:
      theme.colors.midnight,
    color: theme.colors.white,
    fontSize: 16,
  },

  codeInput: {
    textAlign: 'center',
    letterSpacing: 8,
    fontSize: 22,
    fontWeight: '900',
  },

  modalSecondaryRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 10,
  },

  modalSecondary: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor:
      theme.colors.border,
  },

  modalSecondaryText: {
    color:
      theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '800',
  },

  modalHint: {
    marginTop: 7,
    color: theme.colors.muted,
    fontSize: 10,
    lineHeight: 15,
  },

  modalErrorBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor:
      'rgba(231,76,60,.45)',
    backgroundColor:
      'rgba(231,76,60,.08)',
  },

  modalPrimary: {
    marginTop: 18,
    minHeight: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor:
      theme.colors.primary,
  },

  modalCancel: {
    marginTop: 10,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalCancelText: {
    color: theme.colors.muted,
    fontSize: 14,
    fontWeight: '800',
  },
});
