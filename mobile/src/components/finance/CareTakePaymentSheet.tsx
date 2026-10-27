// CARETAKE_PAYMENT_UX_REDESIGN_V1
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  typography,
} from '@/design/typography';

import {
  mobileTheme as theme,
} from '@/design';

type Props = {
  visible:
    boolean;

  title:
    string;

  subtitle:
    string;

  amount:
    string;

  busy?:
    boolean;

  email?:
    string;

  onEmailChange?:
    (value: string) => void;

  emailRequired?:
    boolean;

  onClose:
    () => void;

  onContinue:
    () => void;

  success?:
    boolean;

  successTitle?:
    string;

  successBody?:
    string;

  onSuccessDone?:
    () => void;
};

const METHODS = [
  {
    key:
      'CARD',

    title:
      'Card',

    detail:
      'Visa / Mastercard',

    symbol:
      '▣',
  },

  {
    key:
      'MTN',

    title:
      'MTN MoMo',

    detail:
      'Mobile Money',

    symbol:
      'M',
  },

  {
    key:
      'AIRTEL',

    title:
      'Airtel',

    detail:
      'Mobile Money',

    symbol:
      'A',
  },
] as const;

export function CareTakePaymentSheet({
  visible,
  title,
  subtitle,
  amount,
  busy = false,
  email = '',
  onEmailChange,
  emailRequired = false,
  onClose,
  onContinue,
  success = false,
  successTitle =
    'Payment successful',
  successBody =
    'Your payment has been verified by CareTake.',
  onSuccessDone,
}: Props) {
  return (
    <Modal
      visible={
        visible
      }
      transparent
      animationType="slide"
      onRequestClose={
        busy
          ? undefined
          : onClose
      }
    >
      <View
        style={
          styles.backdrop
        }
      >
        <View
          style={[
            styles.sheet,

            success &&
              styles.successSheet,
          ]}
        >
          {success ? (
            <>
              <View
                style={
                  styles.successIcon
                }
              >
                <Text
                  style={
                    styles.successIconText
                  }
                >
                  ✓
                </Text>
              </View>

              <Text
                style={
                  styles.successTitle
                }
              >
                {
                  successTitle
                }
              </Text>

              <Text
                style={
                  styles.successBody
                }
              >
                {
                  successBody
                }
              </Text>

              <Pressable
                accessibilityRole="button"
                onPress={
                  onSuccessDone ??
                  onClose
                }
                style={
                  styles.successButton
                }
              >
                <Text
                  style={
                    styles.successButtonText
                  }
                >
                  Done
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <View
                style={
                  styles.header
                }
              >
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
                    SECURE CHECKOUT
                  </Text>

                  <Text
                    style={
                      styles.title
                    }
                  >
                    {
                      title
                    }
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close checkout"
                  disabled={
                    busy
                  }
                  onPress={
                    onClose
                  }
                  style={
                    styles.close
                  }
                >
                  <Text
                    style={
                      styles.closeText
                    }
                  >
                    ×
                  </Text>
                </Pressable>
              </View>

              <Text
                style={
                  styles.subtitle
                }
              >
                {
                  subtitle
                }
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
                  TOTAL
                </Text>

                <Text
                  style={
                    styles.amount
                  }
                >
                  {
                    amount
                  }
                </Text>
              </View>

              <Text
                style={
                  styles.sectionLabel
                }
              >
                PAYMENT METHOD
              </Text>

              <View
                style={
                  styles.methods
                }
              >
                {METHODS.map(
                  method => (
                    <View
                      key={
                        method.key
                      }
                      style={
                        styles.method
                      }
                    >
                      <View
                        style={
                          styles.methodIcon
                        }
                      >
                        <Text
                          style={
                            styles.methodIconText
                          }
                        >
                          {
                            method.symbol
                          }
                        </Text>
                      </View>

                      <Text
                        style={
                          styles.methodTitle
                        }
                      >
                        {
                          method.title
                        }
                      </Text>

                      <Text
                        style={
                          styles.methodDetail
                        }
                      >
                        {
                          method.detail
                        }
                      </Text>
                    </View>
                  ),
                )}
              </View>

              <Text
                style={
                  styles.providerHint
                }
              >
                You will choose and enter payment details on Flutterwave's secure payment page. CareTake never stores your card number or Mobile Money PIN.
              </Text>

              {onEmailChange ? (
                <View
                  style={
                    styles.emailBlock
                  }
                >
                  <Text
                    style={
                      styles.inputLabel
                    }
                  >
                    Receipt email
                    {
                      emailRequired
                        ? ' *'
                        : ''
                    }
                  </Text>

                  <TextInput
                    value={
                      email
                    }
                    onChangeText={
                      onEmailChange
                    }
                    autoCapitalize="none"
                    autoCorrect={
                      false
                    }
                    keyboardType="email-address"
                    placeholder="name@example.com"
                    placeholderTextColor={
                      theme.colors.textSecondary
                    }
                    style={
                      styles.input
                    }
                  />
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={
                  busy
                }
                onPress={
                  onContinue
                }
                style={[
                  styles.payButton,

                  busy &&
                    styles.disabled,
                ]}
              >
                {busy ? (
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
                    Pay securely
                  </Text>
                )}
              </Pressable>

              <Text
                style={
                  styles.security
                }
              >
                🔒 Encrypted checkout · Payment is verified server-side before CareTake marks it paid.
              </Text>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles =
  StyleSheet.create({
    backdrop: {
      flex:
        1,

      justifyContent:
        'flex-end',

      backgroundColor:
        'rgba(17, 17, 24, 0.34)',
    },

    sheet: {
      paddingHorizontal:
        20,

      paddingTop:
        20,

      paddingBottom:
        28,

      borderTopLeftRadius:
        30,

      borderTopRightRadius:
        30,

      backgroundColor:
        theme.colors.background,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    successSheet: {
      alignItems:
        'center',

      paddingTop:
        34,

      paddingBottom:
        38,
    },

    header: {
      flexDirection:
        'row',

      alignItems:
        'flex-start',

      justifyContent:
        'space-between',

      gap:
        16,
    },

    headerCopy: {
      flex:
        1,
    },

    eyebrow: {
      ...typography.label,

      color:
        theme.colors.primary,
    },

    title: {
      ...typography.titleLarge,

      marginTop:
        5,

      color:
        theme.colors.text,
    },

    close: {
      width:
        38,

      height:
        38,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        19,

      backgroundColor:
        theme.colors.surface,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,
    },

    closeText: {
      fontSize:
        27,

      lineHeight:
        29,

      color:
        theme.colors.text,
    },

    subtitle: {
      ...typography.body,

      marginTop:
        8,

      color:
        theme.colors.textSecondary,
    },

    amountCard: {
      marginTop:
        20,

      padding:
        18,

      borderRadius:
        20,

      borderWidth:
        1,

      borderColor:
        theme.colors.primary,

      backgroundColor:
        theme.colors.primarySoft,
    },

    amountLabel: {
      ...typography.label,

      color:
        theme.colors.primary,
    },

    amount: {
      ...typography.titleLarge,

      marginTop:
        4,

      color:
        theme.colors.text,
    },

    sectionLabel: {
      ...typography.label,

      marginTop:
        22,

      color:
        theme.colors.textSecondary,
    },

    methods: {
      marginTop:
        10,

      flexDirection:
        'row',

      gap:
        9,
    },

    method: {
      flex:
        1,

      minHeight:
        105,

      padding:
        12,

      borderRadius:
        18,

      borderWidth:
        1,

      borderColor:
        theme.colors.border,

      backgroundColor:
        theme.colors.surface,
    },

    methodIcon: {
      width:
        32,

      height:
        32,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        10,

      backgroundColor:
        theme.colors.primarySoft,
    },

    methodIconText: {
      ...typography.button,

      color:
        theme.colors.primary,
    },

    methodTitle: {
      ...typography.button,

      marginTop:
        9,

      color:
        theme.colors.text,
    },

    methodDetail: {
      ...typography.caption,

      marginTop:
        2,

      color:
        theme.colors.textSecondary,
    },

    providerHint: {
      ...typography.caption,

      marginTop:
        12,

      color:
        theme.colors.textSecondary,
    },

    emailBlock: {
      marginTop:
        17,
    },

    inputLabel: {
      ...typography.label,

      color:
        theme.colors.text,
    },

    input: {
      ...typography.body,

      minHeight:
        52,

      marginTop:
        8,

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
        theme.colors.surface,
    },

    payButton: {
      minHeight:
        56,

      marginTop:
        20,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        17,

      backgroundColor:
        theme.colors.primary,
    },

    payButtonText: {
      ...typography.button,

      color:
        theme.colors.textInverse,
    },

    security: {
      ...typography.caption,

      marginTop:
        11,

      textAlign:
        'center',

      color:
        theme.colors.textSecondary,
    },

    disabled: {
      opacity:
        0.55,
    },

    successIcon: {
      width:
        72,

      height:
        72,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        36,

      backgroundColor:
        theme.colors.successSoft,
    },

    successIconText: {
      fontSize:
        34,

      color:
        theme.colors.success,
    },

    successTitle: {
      ...typography.titleLarge,

      marginTop:
        18,

      textAlign:
        'center',

      color:
        theme.colors.text,
    },

    successBody: {
      ...typography.body,

      maxWidth:
        330,

      marginTop:
        8,

      textAlign:
        'center',

      color:
        theme.colors.textSecondary,
    },

    successButton: {
      minHeight:
        52,

      alignSelf:
        'stretch',

      marginTop:
        24,

      alignItems:
        'center',

      justifyContent:
        'center',

      borderRadius:
        16,

      backgroundColor:
        theme.colors.success,
    },

    successButtonText: {
      ...typography.button,

      color:
        '#FFFFFF',
    },
  });
