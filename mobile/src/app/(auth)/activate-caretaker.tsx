import {
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
  activateCaretaker,
} from '@/lib/auth-api';

import {
  ApiError,
} from '@/lib/api';

import {
  theme,
} from '@/lib/theme';

function firstParam(
  value:
    | string
    | string[]
    | undefined,
) {
  return Array.isArray(value)
    ? value[0] ?? ''
    : value ?? '';
}

function errorMessage(
  error: unknown,
) {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (
      error as {
        message?: unknown;
      }
    ).message === 'string'
  ) {
    return (
      error as {
        message: string;
      }
    ).message;
  }

  return 'We could not activate your account. Please try again.';
}

export default function ActivateCaretakerScreen() {
  const params =
    useLocalSearchParams<{
      activationId?: string;
      code?: string;
    }>();

  const [
    activationId,
    setActivationId,
  ] = useState(
    firstParam(
      params.activationId,
    ),
  );

  const [
    code,
    setCode,
  ] = useState(
    firstParam(
      params.code,
    ),
  );

  const [
    password,
    setPassword,
  ] = useState('');

  const [
    confirmPassword,
    setConfirmPassword,
  ] = useState('');

  const [
    showPassword,
    setShowPassword,
  ] = useState(false);

  const [
    submitting,
    setSubmitting,
  ] = useState(false);

  const [
    serverError,
    setServerError,
  ] =
    useState<string | null>(
      null,
    );

  const [
    touched,
    setTouched,
  ] = useState({
    activationId: false,
    code: false,
    password: false,
    confirmPassword: false,
  });

  const errors =
    useMemo(() => {
      const next: {
        activationId?: string;
        code?: string;
        password?: string;
        confirmPassword?: string;
      } = {};

      if (
        !activationId.trim()
      ) {
        next.activationId =
          'Enter your activation ID.';
      }

      if (!code.trim()) {
        next.code =
          'Enter your activation code.';
      }

      if (
        password.length < 15
      ) {
        next.password =
          'Use at least 15 characters.';
      } else if (
        password.length > 128
      ) {
        next.password =
          'Password cannot exceed 128 characters.';
      }

      if (
        !confirmPassword
      ) {
        next.confirmPassword =
          'Confirm your password.';
      } else if (
        confirmPassword !==
        password
      ) {
        next.confirmPassword =
          'Passwords do not match.';
      }

      return next;
    }, [
      activationId,
      code,
      password,
      confirmPassword,
    ]);

  const valid =
    Object.keys(errors)
      .length === 0;

  function markTouched(
    field:
      | 'activationId'
      | 'code'
      | 'password'
      | 'confirmPassword',
  ) {
    setTouched(
      (current) => ({
        ...current,
        [field]: true,
      }),
    );
  }

  async function submit() {
    if (
      submitting ||
      !valid
    ) {
      setTouched({
        activationId: true,
        code: true,
        password: true,
        confirmPassword: true,
      });

      return;
    }

    setSubmitting(true);
    setServerError(null);

    try {
      await activateCaretaker(
        activationId,
        code,
        password,
      );

      router.replace({
        pathname:
          '/(auth)/login',
        params: {
          activated:
            'caretaker',
        },
      });
    } catch (error) {
      setServerError(
        errorMessage(error),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView
      style={styles.safe}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          contentContainerStyle={
            styles.content
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={
            false
          }
        >
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.replace(
                '/(auth)/login',
              )
            }
            style={
              styles.backButton
            }
          >
            <Text
              style={
                styles.backText
              }
            >
              ‹ Back to sign in
            </Text>
          </Pressable>

          <View
            style={styles.header}
          >
            <Text
              style={
                styles.eyebrow
              }
            >
              CARETAKE
            </Text>

            <Text
              style={styles.title}
            >
              Activate your
              Caretaker account
            </Text>

            <Text
              style={
                styles.subtitle
              }
            >
              Use the activation
              details sent by
              Caretake, then create
              your private password.
            </Text>
          </View>

          {serverError ? (
            <View
              style={
                styles.errorBanner
              }
            >
              <Text
                style={
                  styles.errorBannerText
                }
              >
                {serverError}
              </Text>
            </View>
          ) : null}

          <View
            style={styles.form}
          >
            <Field
              label="Activation ID"
              value={
                activationId
              }
              onChangeText={
                setActivationId
              }
              onBlur={() =>
                markTouched(
                  'activationId',
                )
              }
              error={
                touched.activationId
                  ? errors.activationId
                  : undefined
              }
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Activation ID"
            />

            <Field
              label="Activation code"
              value={code}
              onChangeText={
                setCode
              }
              onBlur={() =>
                markTouched(
                  'code',
                )
              }
              error={
                touched.code
                  ? errors.code
                  : undefined
              }
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Enter code"
            />

            <Field
              label="Create password"
              hint="Use a passphrase of at least 15 characters."
              value={password}
              onChangeText={
                setPassword
              }
              onBlur={() =>
                markTouched(
                  'password',
                )
              }
              error={
                touched.password
                  ? errors.password
                  : undefined
              }
              secureTextEntry={
                !showPassword
              }
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Field
              label="Confirm password"
              value={
                confirmPassword
              }
              onChangeText={
                setConfirmPassword
              }
              onBlur={() =>
                markTouched(
                  'confirmPassword',
                )
              }
              error={
                touched.confirmPassword
                  ? errors.confirmPassword
                  : undefined
              }
              secureTextEntry={
                !showPassword
              }
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{
                checked:
                  showPassword,
              }}
              onPress={() =>
                setShowPassword(
                  (current) =>
                    !current,
                )
              }
              style={
                styles.showPasswordRow
              }
            >
              <View
                style={[
                  styles.checkbox,
                  showPassword &&
                    styles.checkboxChecked,
                ]}
              >
                {showPassword ? (
                  <Text
                    style={
                      styles.checkmark
                    }
                  >
                    ✓
                  </Text>
                ) : null}
              </View>

              <Text
                style={
                  styles.showPasswordText
                }
              >
                Show password
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled:
                  !valid ||
                  submitting,
              }}
              disabled={
                !valid ||
                submitting
              }
              onPress={() =>
                void submit()
              }
              style={({ pressed }) => [
                styles.activateButton,

                (!valid ||
                  submitting) &&
                  styles.activateDisabled,

                pressed &&
                  valid &&
                  !submitting &&
                  styles.activatePressed,
              ]}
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
                    styles.activateText
                  }
                >
                  Activate account
                </Text>
              )}
            </Pressable>

            <View
              style={
                styles.helpCard
              }
            >
              <Text
                style={
                  styles.helpTitle
                }
              >
                Can't activate your
                account?
              </Text>

              <Text
                style={
                  styles.helpBody
                }
              >
                Check that you are
                using the latest
                activation details
                sent by Caretake.
                Activation details
                may expire or become
                invalid after use.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChangeText:
    (
      value: string,
    ) => void;
  onBlur: () => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoCapitalize?:
    | 'none'
    | 'sentences'
    | 'words'
    | 'characters';
  autoCorrect?: boolean;
};

function Field({
  label,
  hint,
  error,
  ...props
}: FieldProps) {
  return (
    <View
      style={
        styles.field
      }
    >
      <Text
        style={
          styles.label
        }
      >
        {label}
      </Text>

      <TextInput
        {...props}
        placeholderTextColor={
          theme.colors.muted
        }
        style={[
          styles.input,
          error
            ? styles.inputError
            : null,
        ]}
      />

      {error ? (
        <Text
          style={
            styles.fieldError
          }
        >
          {error}
        </Text>
      ) : hint ? (
        <Text
          style={
            styles.hint
          }
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles =
  StyleSheet.create({
    flex: {
      flex: 1,
    },

    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.midnight,
    },

    content: {
      flexGrow: 1,
      width: '100%',
      maxWidth: 600,
      alignSelf: 'center',
      paddingHorizontal: 22,
      paddingTop: 8,
      paddingBottom: 44,
    },

    backButton: {
      alignSelf:
        'flex-start',
      minHeight: 44,
      justifyContent:
        'center',
    },

    backText: {
      color:
        theme.colors
          .primaryLight,
      fontSize: 15,
      fontWeight: '700',
    },

    header: {
      marginTop: 22,
      marginBottom: 28,
    },

    eyebrow: {
      color:
        theme.colors.primary,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1.4,
    },

    title: {
      marginTop: 9,
      color:
        theme.colors.white,
      fontSize: 34,
      lineHeight: 41,
      fontWeight: '800',
      letterSpacing: -1,
    },

    subtitle: {
      marginTop: 12,
      color:
        theme.colors.muted,
      fontSize: 15,
      lineHeight: 23,
    },

    errorBanner: {
      marginBottom: 18,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.error,
      backgroundColor:
        theme.colors.card,
    },

    errorBannerText: {
      color:
        theme.colors.error,
      fontSize: 14,
      lineHeight: 20,
    },

    form: {
      gap: 18,
    },

    field: {
      gap: 7,
    },

    label: {
      color:
        theme.colors.white,
      fontSize: 14,
      fontWeight: '700',
    },

    input: {
      minHeight: 52,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.card,
      paddingHorizontal: 15,
      color:
        theme.colors.white,
      fontSize: 16,
    },

    inputError: {
      borderColor:
        theme.colors.error,
    },

    fieldError: {
      color:
        theme.colors.error,
      fontSize: 12,
      lineHeight: 17,
    },

    hint: {
      color:
        theme.colors.muted,
      fontSize: 12,
      lineHeight: 17,
    },

    showPasswordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 40,
    },

    checkbox: {
      width: 22,
      height: 22,
      alignItems:
        'center',
      justifyContent:
        'center',
      borderRadius: 6,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.card,
    },

    checkboxChecked: {
      borderColor:
        theme.colors.primary,
      backgroundColor:
        theme.colors.primary,
    },

    checkmark: {
      color:
        theme.colors.midnight,
      fontSize: 14,
      fontWeight: '900',
    },

    showPasswordText: {
      color:
        theme.colors
          .textSecondary,
      fontSize: 14,
    },

    activateButton: {
      minHeight: 54,
      marginTop: 3,
      alignItems:
        'center',
      justifyContent:
        'center',
      borderRadius: 16,
      backgroundColor:
        theme.colors.primary,
    },

    activateDisabled: {
      opacity: 0.45,
    },

    activatePressed: {
      opacity: 0.85,
    },

    activateText: {
      color:
        theme.colors.midnight,
      fontSize: 16,
      fontWeight: '800',
    },

    helpCard: {
      marginTop: 8,
      padding: 17,
      borderRadius: 16,
      borderWidth: 1,
      borderColor:
        theme.colors.divider,
      backgroundColor:
        theme.colors.card,
    },

    helpTitle: {
      color:
        theme.colors.white,
      fontSize: 14,
      fontWeight: '700',
    },

    helpBody: {
      marginTop: 6,
      color:
        theme.colors.muted,
      fontSize: 13,
      lineHeight: 20,
    },
  });