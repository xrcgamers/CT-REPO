// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
// CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
// CARETAKE_PAYOUT_CADENCE_PHASE_C_V1
import {
  useCallback,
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
  useFocusEffect,
} from 'expo-router';
import { safeBack } from '@/lib/navigation';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  typography as careTypography,
} from '@/design/typography';

import {
  mobileTheme as theme,
} from '@/design';

import {
  disableDefaultCaretakerPayoutDestination,
  getCaretakerPayoutCadence,
  getDefaultCaretakerPayoutDestination,
  getUgandaPayoutBankBranches,
  getUgandaPayoutBanks,
  saveDefaultCaretakerPayoutDestination,
  updateCaretakerPayoutCadence,
  type CaretakerPayoutCadence,
  type CaretakerPayoutDestination,
  type CaretakerPayoutMethodType,
  type MobileMoneyProvider,
  type UgandaPayoutBank,
  type UgandaPayoutBankBranch,
} from '@/lib/finance-api';

import {
  getUserErrorMessage,
} from '@/lib/user-error';

import {
  InlineFieldError,
} from '@/components/form/InlineFieldError';

export default function CaretakerPayoutMethodScreen() {
  const [
    destination,
    setDestination,
  ] =
    useState<
      CaretakerPayoutDestination | null
    >(null);

  const [
    method,
    setMethod,
  ] =
    useState<
      CaretakerPayoutMethodType
    >(
      'MOBILE_MONEY',
    );

  const [
    payoutCadence,
    setPayoutCadence,
  ] =
    useState<
      CaretakerPayoutCadence
    >(
      'WEEKLY',
    );

  const [
    savingCadence,
    setSavingCadence,
  ] =
    useState(
      false,
    );

  const [
    provider,
    setProvider,
  ] =
    useState<
      MobileMoneyProvider
    >(
      'MTN_MOMO',
    );

  const [
    mobileNumber,
    setMobileNumber,
  ] =
    useState('');

  const [
    accountName,
    setAccountName,
  ] =
    useState('');

  const [
    bankName,
    setBankName,
  ] =
    useState('');

  const [
    bankCode,
    setBankCode,
  ] =
    useState('');

  const [
    selectedBankId,
    setSelectedBankId,
  ] =
    useState('');

  const [
    bankOptions,
    setBankOptions,
  ] =
    useState<
      UgandaPayoutBank[]
    >([]);

  const [
    bankOptionsLoading,
    setBankOptionsLoading,
  ] =
    useState(
      false,
    );

  const [
    branchOptions,
    setBranchOptions,
  ] =
    useState<
      UgandaPayoutBankBranch[]
    >([]);

  const [
    branchOptionsLoading,
    setBranchOptionsLoading,
  ] =
    useState(
      false,
    );

  const [
    bankBranchCode,
    setBankBranchCode,
  ] =
    useState('');

  const [
    bankAccountNumber,
    setBankAccountNumber,
  ] =
    useState('');

  const [
    bankAccountName,
    setBankAccountName,
  ] =
    useState('');

  const [
    loading,
    setLoading,
  ] =
    useState(
      true,
    );

  const [
    saving,
    setSaving,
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
    message,
    setMessage,
  ] =
    useState('');

  const load =
    useCallback(
      async () => {
        setLoading(
          true,
        );

        setError('');

        try {
          setBankOptionsLoading(
            true,
          );

          const [
            response,
            cadenceResponse,
            banksResponse,
          ] =
            await Promise.all([
              getDefaultCaretakerPayoutDestination(),
              getCaretakerPayoutCadence(),
              getUgandaPayoutBanks(),
            ]);

          const row =
            response.data;

          const banks =
            banksResponse.data;

          setBankOptions(
            banks,
          );

          setBankOptionsLoading(
            false,
          );

          setPayoutCadence(
            cadenceResponse
              .data
              .payoutCadence,
          );

          setDestination(
            row,
          );

          if (row) {
            setMethod(
              row.type,
            );

            if (
              row.mobileMoneyProvider
            ) {
              setProvider(
                row.mobileMoneyProvider,
              );
            }

            setMobileNumber(
              row.mobileMoneyNumber ??
              '',
            );

            setAccountName(
              row.mobileMoneyName ??
              '',
            );

            setBankName(
              row.bankName ??
              '',
            );

            setBankCode(
              row.bankCode ??
              '',
            );

            setBankBranchCode(
              row.bankBranchCode ??
              '',
            );

            if (
              row.type ===
                'BANK' &&
              row.bankCode
            ) {
              const matchedBank =
                banks.find(
                  bank =>
                    bank.code ===
                    row.bankCode,
                );

              if (matchedBank) {
                setSelectedBankId(
                  matchedBank.id,
                );

                setBranchOptionsLoading(
                  true,
                );

                try {
                  const branchesResponse =
                    await getUgandaPayoutBankBranches(
                      matchedBank.id,
                    );

                  setBranchOptions(
                    branchesResponse.data,
                  );
                } finally {
                  setBranchOptionsLoading(
                    false,
                  );
                }
              }
            }

            setBankAccountNumber(
              row.bankAccountNumber ??
              '',
            );

            setBankAccountName(
              row.bankAccountName ??
              '',
            );
          }
        } catch (err) {
          setError(
            getUserErrorMessage(
              err,
              'We could not load your payout method.',
            ),
          );
        } finally {
          setBankOptionsLoading(
            false,
          );

          setBranchOptionsLoading(
            false,
          );

          setLoading(
            false,
          );
        }
      },
      [],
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

  const mobileNumberError =
    method ===
      'MOBILE_MONEY' &&
    !/^\+?\d{9,15}$/.test(
      mobileNumber.replace(
        /[\s-]/g,
        '',
      ),
    )
      ? 'Enter a valid Mobile Money number.'
      : '';

  const accountNameError =
    method ===
      'MOBILE_MONEY' &&
    accountName.trim().length <
      2
      ? 'Enter the registered Mobile Money account name.'
      : '';

  const bankNameError =
    method ===
      'BANK' &&
    (
      !selectedBankId ||
      bankName.trim().length <
        2
    )
      ? 'Select a bank.'
      : '';

  const bankCodeError =
    method ===
      'BANK' &&
    bankCode.trim().length <
      2
      ? 'Select a bank.'
      : '';

  const bankBranchCodeError =
    method ===
      'BANK' &&
    bankBranchCode.trim().length <
      2
      ? 'Select a bank branch.'
      : '';

  const bankAccountError =
    method ===
      'BANK' &&
    bankAccountNumber.trim().length <
      4
      ? 'Enter a valid bank account number.'
      : '';

  const bankAccountNameError =
    method ===
      'BANK' &&
    bankAccountName.trim().length <
      2
      ? 'Enter the bank account name.'
      : '';

  const payoutFormError =
    mobileNumberError ||
    accountNameError ||
    bankNameError ||
    bankCodeError ||
    bankBranchCodeError ||
    bankAccountError ||
    bankAccountNameError;

  /*
   * CARETAKE_PAYOUT_CADENCE_PHASE_C_V1
   *
   * Save payout timing independently from the destination. This avoids
   * forcing a verified Mobile Money/bank destination back into
   * PENDING_VERIFICATION just because timing changed.
   */
  async function saveCadence() {
    if (
      savingCadence
    ) {
      return;
    }

    setSavingCadence(
      true,
    );

    setError('');
    setMessage('');

    try {
      const response =
        await updateCaretakerPayoutCadence(
          payoutCadence,
        );

      setPayoutCadence(
        response.data
          .payoutCadence,
      );

      setMessage(
        response.message,
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'We could not save your payout timing.',
        ),
      );
    } finally {
      setSavingCadence(
        false,
      );
    }
  }

  async function save() {
    if (saving) {
      return;
    }

    if (
      payoutFormError
    ) {
      setError(
        payoutFormError,
      );

      return;
    }

    setSaving(
      true,
    );

    setError('');
    setMessage('');

    try {
      const response =
        method ===
        'MOBILE_MONEY'
          ? await saveDefaultCaretakerPayoutDestination({
              type:
                'MOBILE_MONEY',

              mobileMoneyProvider:
                provider,

              mobileMoneyNumber:
                mobileNumber.trim(),

              mobileMoneyName:
                accountName.trim(),
            })
          : await saveDefaultCaretakerPayoutDestination({
              type:
                'BANK',

              bankName:
                bankName.trim(),

              bankCode:
                bankCode.trim(),

              bankBranchCode:
                bankBranchCode.trim(),

              bankAccountNumber:
                bankAccountNumber.trim(),

              bankAccountName:
                bankAccountName.trim(),
            });

      setDestination(
        response.data,
      );

      setMessage(
        response.message,
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'We could not save your payout method.',
        ),
      );
    } finally {
      setSaving(
        false,
      );
    }
  }

  async function remove() {
    if (
      saving ||
      !destination
    ) {
      return;
    }

    setSaving(
      true,
    );

    setError('');
    setMessage('');

    try {
      await disableDefaultCaretakerPayoutDestination();

      setDestination(
        null,
      );

      setMessage(
        'Payout method removed.',
      );
    } catch (err) {
      setError(
        getUserErrorMessage(
          err,
          'We could not remove your payout method.',
        ),
      );
    } finally {
      setSaving(
        false,
      );
    }
  }

  return (
    <SafeAreaView
      style={
        styles.safe
      }
      edges={[
        'top',
      ]}
    >
      <ScrollView
        showsVerticalScrollIndicator={
          false
        }
        contentContainerStyle={
          styles.content
        }
      >
        <Pressable
          onPress={() =>
            safeBack('/(caretaker)/earnings')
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
            Back
          </Text>
        </Pressable>

        <View>
          <Text
            style={
              styles.eyebrow
            }
          >
            CONTRACT PAYOUTS
          </Text>

          <Text
            style={
              styles.title
            }
          >
            Payout method
          </Text>

          <Text
            style={
              styles.subtitle
            }
          >
            Choose where CareTake should send your contract earnings.
          </Text>
        </View>

        {loading ? (
          <View
            style={
              styles.loading
            }
          >
            <ActivityIndicator
              color={
                theme.colors.primary
              }
            />
          </View>
        ) : (
          <>
            {destination ? (
              <View
                style={
                  styles.statusCard
                }
              >
                <Text
                  style={
                    styles.statusLabel
                  }
                >
                  STATUS
                </Text>

                <Text
                  style={
                    styles.statusValue
                  }
                >
                  {destination.status ===
                  'ACTIVE'
                    ? 'Verified'
                    : destination.status ===
                        'PENDING_VERIFICATION'
                      ? 'Verification pending'
                      : destination.status ===
                          'REJECTED'
                        ? 'Needs correction'
                        : 'Disabled'}
                </Text>

                <Text
                  style={
                    styles.helper
                  }
                >
                  {destination.status ===
                  'ACTIVE'
                    ? 'CareTake can send eligible contract payouts to this destination.'
                    : destination.status ===
                        'REJECTED'
                      ? 'CareTake could not verify this payout destination. Correct the details below and save again to resubmit it.'
                      : 'CareTake must verify this payout destination before any contract payout can be sent.'}
                </Text>

                {destination.status ===
                  'REJECTED' &&
                destination.rejectionReason ? (
                  <Text
                    style={
                      styles.error
                    }
                  >
                    {destination.rejectionReason}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {error ? (
              <Text
                style={
                  styles.error
                }
              >
                {error}
              </Text>
            ) : null}

            {message ? (
              <Text
                style={
                  styles.success
                }
              >
                {message}
              </Text>
            ) : null}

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
                Payout timing
              </Text>

              <Text
                style={
                  styles.helper
                }
              >
                Choose when completed contract earnings become eligible for CareTake to release.
              </Text>

              <View
                style={
                  styles.segment
                }
              >
                <Pressable
                  disabled={
                    savingCadence
                  }
                  onPress={() =>
                    setPayoutCadence(
                      'AFTER_EACH_SESSION',
                    )
                  }
                  style={[
                    styles.segmentItem,

                    payoutCadence ===
                      'AFTER_EACH_SESSION' &&
                      styles.segmentActive,
                  ]}
                >
                  <Text
                    style={
                      payoutCadence ===
                        'AFTER_EACH_SESSION'
                        ? styles.segmentTextActive
                        : styles.segmentText
                    }
                  >
                    After each session
                  </Text>
                </Pressable>

                <Pressable
                  disabled={
                    savingCadence
                  }
                  onPress={() =>
                    setPayoutCadence(
                      'WEEKLY',
                    )
                  }
                  style={[
                    styles.segmentItem,

                    payoutCadence ===
                      'WEEKLY' &&
                      styles.segmentActive,
                  ]}
                >
                  <Text
                    style={
                      payoutCadence ===
                        'WEEKLY'
                        ? styles.segmentTextActive
                        : styles.segmentText
                    }
                  >
                    Weekly
                  </Text>
                </Pressable>
              </View>

              <Text
                style={
                  styles.footnote
                }
              >
                After each session makes an earned payout eligible immediately. Weekly payouts become eligible in the next Monday payout cycle.
              </Text>

              <Pressable
                disabled={
                  savingCadence
                }
                onPress={() =>
                  void saveCadence()
                }
                style={[
                  styles.primary,

                  savingCadence &&
                    styles.disabled,
                ]}
              >
                {savingCadence ? (
                  <ActivityIndicator
                    color="#FFFFFF"
                  />
                ) : (
                  <Text
                    style={
                      styles.primaryText
                    }
                  >
                    Save payout timing
                  </Text>
                )}
              </Pressable>
            </View>

            <View
              style={
                styles.segment
              }
            >
              <Pressable
                onPress={() =>
                  setMethod(
                    'MOBILE_MONEY',
                  )
                }
                style={[
                  styles.segmentItem,

                  method ===
                    'MOBILE_MONEY' &&
                    styles.segmentActive,
                ]}
              >
                <Text
                  style={
                    method ===
                    'MOBILE_MONEY'
                      ? styles.segmentTextActive
                      : styles.segmentText
                  }
                >
                  Mobile Money
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setMethod(
                    'BANK',
                  )
                }
                style={[
                  styles.segmentItem,

                  method ===
                    'BANK' &&
                    styles.segmentActive,
                ]}
              >
                <Text
                  style={
                    method ===
                    'BANK'
                      ? styles.segmentTextActive
                      : styles.segmentText
                  }
                >
                  Bank
                </Text>
              </Pressable>
            </View>

            {method ===
            'MOBILE_MONEY' ? (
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
                  Mobile Money
                </Text>

                <Text
                  style={
                    styles.label
                  }
                >
                  Provider
                </Text>

                <View
                  style={
                    styles.segment
                  }
                >
                  <Pressable
                    onPress={() =>
                      setProvider(
                        'MTN_MOMO',
                      )
                    }
                    style={[
                      styles.segmentItem,

                      provider ===
                        'MTN_MOMO' &&
                        styles.segmentActive,
                    ]}
                  >
                    <Text
                      style={
                        provider ===
                        'MTN_MOMO'
                          ? styles.segmentTextActive
                          : styles.segmentText
                      }
                    >
                      MTN MoMo
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      setProvider(
                        'AIRTEL_MONEY',
                      )
                    }
                    style={[
                      styles.segmentItem,

                      provider ===
                        'AIRTEL_MONEY' &&
                        styles.segmentActive,
                    ]}
                  >
                    <Text
                      style={
                        provider ===
                        'AIRTEL_MONEY'
                          ? styles.segmentTextActive
                          : styles.segmentText
                      }
                    >
                      Airtel Money
                    </Text>
                  </Pressable>
                </View>

                <Text
                  style={
                    styles.label
                  }
                >
                  Mobile Money number
                </Text>

                <TextInput
                  value={
                    mobileNumber
                  }
                  onChangeText={
                    setMobileNumber
                  }
                  keyboardType="phone-pad"
                  placeholder="+2567..."
                  placeholderTextColor={
                    theme.colors.textSecondary
                  }
                  style={
                    styles.input
                  }
                />

                <InlineFieldError
                  message={
                    mobileNumberError
                  }
                />

                <Text
                  style={
                    styles.label
                  }
                >
                  Registered account name
                </Text>

                <TextInput
                  value={
                    accountName
                  }
                  onChangeText={
                    setAccountName
                  }
                  placeholder="Account holder name"
                  placeholderTextColor={
                    theme.colors.textSecondary
                  }
                  style={
                    styles.input
                  }
                />

                <InlineFieldError
                  message={
                    accountNameError
                  }
                />
              </View>
            ) : (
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
                  Bank account
                </Text>

                <Text
                  style={
                    styles.label
                  }
                >
                  Bank
                </Text>

                {bankOptionsLoading ? (
                  <ActivityIndicator
                    color={
                      theme.colors.primary
                    }
                  />
                ) : (
                  <View
                    style={
                      styles.optionList
                    }
                  >
                    {bankOptions.map(
                      bank => (
                        <Pressable
                          key={
                            bank.id
                          }
                          disabled={
                            saving
                          }
                          onPress={() => {
                            setSelectedBankId(
                              bank.id,
                            );

                            setBankName(
                              bank.name,
                            );

                            setBankCode(
                              bank.code,
                            );

                            setBankBranchCode(
                              '',
                            );

                            setBranchOptions(
                              [],
                            );

                            setBranchOptionsLoading(
                              true,
                            );

                            void getUgandaPayoutBankBranches(
                              bank.id,
                            )
                              .then(
                                response =>
                                  setBranchOptions(
                                    response.data,
                                  ),
                              )
                              .catch(
                                err =>
                                  setError(
                                    getUserErrorMessage(
                                      err,
                                      'We could not load branches for that bank.',
                                    ),
                                  ),
                              )
                              .finally(
                                () =>
                                  setBranchOptionsLoading(
                                    false,
                                  ),
                              );
                          }}
                          style={[
                            styles.optionItem,

                            selectedBankId ===
                              bank.id &&
                              styles.optionItemActive,
                          ]}
                        >
                          <Text
                            style={
                              selectedBankId ===
                                bank.id
                                ? styles.optionTextActive
                                : styles.optionText
                            }
                          >
                            {bank.name}
                          </Text>

                          <Text
                            style={
                              styles.footnote
                            }
                          >
                            {bank.code}
                          </Text>
                        </Pressable>
                      ),
                    )}
                  </View>
                )}

                <InlineFieldError
                  message={
                    bankNameError ||
                    bankCodeError
                  }
                />

                <Text
                  style={
                    styles.label
                  }
                >
                  Bank branch
                </Text>

                {!selectedBankId ? (
                  <Text
                    style={
                      styles.helper
                    }
                  >
                    Select a bank first.
                  </Text>
                ) : branchOptionsLoading ? (
                  <ActivityIndicator
                    color={
                      theme.colors.primary
                    }
                  />
                ) : (
                  <View
                    style={
                      styles.optionList
                    }
                  >
                    {branchOptions.map(
                      branch => (
                        <Pressable
                          key={
                            branch.id
                          }
                          disabled={
                            saving
                          }
                          onPress={() =>
                            setBankBranchCode(
                              branch.code,
                            )
                          }
                          style={[
                            styles.optionItem,

                            bankBranchCode ===
                              branch.code &&
                              styles.optionItemActive,
                          ]}
                        >
                          <Text
                            style={
                              bankBranchCode ===
                                branch.code
                                ? styles.optionTextActive
                                : styles.optionText
                            }
                          >
                            {branch.name}
                          </Text>

                          <Text
                            style={
                              styles.footnote
                            }
                          >
                            {branch.code}
                          </Text>
                        </Pressable>
                      ),
                    )}

                    {!branchOptions.length ? (
                      <Text
                        style={
                          styles.helper
                        }
                      >
                        No branches were returned for this bank. Contact CareTake before saving this payout method.
                      </Text>
                    ) : null}
                  </View>
                )}

                <InlineFieldError
                  message={
                    bankBranchCodeError
                  }
                />

                <Text
                  style={
                    styles.label
                  }
                >
                  Account number
                </Text>

                <TextInput
                  value={
                    bankAccountNumber
                  }
                  onChangeText={
                    setBankAccountNumber
                  }
                  keyboardType="number-pad"
                  placeholder="Account number"
                  placeholderTextColor={
                    theme.colors.textSecondary
                  }
                  style={
                    styles.input
                  }
                />

                <InlineFieldError
                  message={
                    bankAccountError
                  }
                />

                <Text
                  style={
                    styles.label
                  }
                >
                  Account name
                </Text>

                <TextInput
                  value={
                    bankAccountName
                  }
                  onChangeText={
                    setBankAccountName
                  }
                  placeholder="Account holder name"
                  placeholderTextColor={
                    theme.colors.textSecondary
                  }
                  style={
                    styles.input
                  }
                />

                <InlineFieldError
                  message={
                    bankAccountNameError
                  }
                />
              </View>
            )}

            <Pressable
              disabled={
                saving
              }
              onPress={() =>
                void save()
              }
              style={[
                styles.primary,

                saving &&
                  styles.disabled,
              ]}
            >
              {saving ? (
                <ActivityIndicator
                  color="#FFFFFF"
                />
              ) : (
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  Save payout method
                </Text>
              )}
            </Pressable>

            {destination ? (
              <Pressable
                disabled={
                  saving
                }
                onPress={() =>
                  void remove()
                }
                style={
                  styles.remove
                }
              >
                <Text
                  style={
                    styles.removeText
                  }
                >
                  Remove payout method
                </Text>
              </Pressable>
            ) : null}

            <Text
              style={
                styles.footnote
              }
            >
              Editing a verified payout method requires CareTake to verify it again before future payouts can be sent.
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex:
        1,

      backgroundColor:
        theme.colors.background,
    },

    content: {
      padding:
        20,

      paddingBottom:
        120,

      gap:
        16,
    },

    back: {
      alignSelf:
        'flex-start',

      paddingVertical:
        8,
    },

    backText: {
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

      marginTop:
        4,

      color:
        theme.colors.text,
    },

    subtitle: {
      ...careTypography.body,

      marginTop:
        6,

      color:
        theme.colors.textSecondary,
    },

    loading: {
      paddingVertical:
        50,

      alignItems:
        'center',
    },

    statusCard: {
      padding:
        18,

      borderRadius:
        18,

      gap:
        6,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    statusLabel: {
      ...careTypography.label,

      color:
        theme.colors.textSecondary,
    },

    statusValue: {
      ...careTypography.headline,

      color:
        theme.colors.text,
    },

    helper: {
      ...careTypography.body,

      color:
        theme.colors.textSecondary,
    },

    error: {
      ...careTypography.body,

      padding:
        12,

      borderRadius:
        12,

      color:
        theme.colors.danger,

      backgroundColor:
        theme.colors.dangerSoft,
    },

    success: {
      ...careTypography.body,

      padding:
        12,

      borderRadius:
        12,

      color:
        theme.colors.success,

      backgroundColor:
        theme.colors.successSoft,
    },

    segment: {
      flexDirection:
        'row',

      gap:
        8,
    },

    segmentItem: {
      flex:
        1,

      minHeight:
        46,

      alignItems:
        'center',

      justifyContent:
        'center',

      paddingHorizontal:
        12,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      borderRadius:
        14,

      backgroundColor:
        theme.colors.surface,
    },

    segmentActive: {
      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.primarySoft,
    },

    segmentText: {
      ...careTypography.button,

      color:
        theme.colors.textSecondary,
    },

    segmentTextActive: {
      ...careTypography.button,

      color:
        theme.colors.primary,
    },

    optionList: {
      gap:
        8,
    },

    optionItem: {
      minHeight:
        48,

      paddingVertical:
        10,

      paddingHorizontal:
        12,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      borderRadius:
        14,

      backgroundColor:
        theme.colors.background,
    },

    optionItemActive: {
      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.primarySoft,
    },

    optionText: {
      ...careTypography.button,

      color:
        theme.colors.text,
    },

    optionTextActive: {
      ...careTypography.button,

      color:
        theme.colors.primary,
    },

    card: {
      padding:
        18,

      borderRadius:
        20,

      gap:
        10,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    cardTitle: {
      ...careTypography.headline,

      marginBottom:
        4,

      color:
        theme.colors.text,
    },

    label: {
      ...careTypography.label,

      color:
        theme.colors.textSecondary,
    },

    input: {
      minHeight:
        50,

      paddingHorizontal:
        14,

      borderRadius:
        14,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      color:
        theme.colors.text,

      backgroundColor:
        theme.colors.background,
    },

    primary: {
      minHeight:
        52,

      borderRadius:
        15,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.primary,
    },

    primaryText: {
      ...careTypography.button,

      color:
        '#FFFFFF',
    },

    disabled: {
      opacity:
        0.55,
    },

    remove: {
      minHeight:
        46,

      alignItems:
        'center',

      justifyContent:
        'center',
    },

    removeText: {
      ...careTypography.button,

      color:
        theme.colors.danger,
    },

    footnote: {
      ...careTypography.caption,

      color:
        theme.colors.textSecondary,
    },
  });
