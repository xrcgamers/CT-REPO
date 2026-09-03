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
} from 'expo-router';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  registerClient,
} from '@/lib/api';

import {
  useAuth,
} from '@/context/auth-context';

import {
  theme,
} from '@/lib/theme';

type FieldName =
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'password'
  | 'confirmPassword';

type TouchedState =
  Partial<
    Record<
      FieldName,
      boolean
    >
  >;

function normalizePhone(
  value: string,
) {
  const phone =
    value.trim();

  if (!phone) {
    return undefined;
  }

  if (
    /^07\d{8}$/.test(phone)
  ) {
    return `+256${phone.slice(1)}`;
  }

  return phone;
}

function validateEmail(
  value: string,
) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    value.trim(),
  );
}

function validatePhone(
  value: string,
) {
  const phone =
    value.trim();

  if (!phone) {
    return true;
  }

  return /^(?:0|\+256)7\d{8}$/.test(
    phone,
  );
}

function getErrorMessage(
  error: unknown,
) {
  if (
    error &&
    typeof error === 'object'
  ) {
    const candidate =
      error as {
        message?: unknown;
      };

    if (
      typeof candidate.message ===
      'string'
    ) {
      return candidate.message;
    }
  }

  return 'We could not create your account. Please try again.';
}

export default function RegisterScreen() {
  const {
  signIn,
} = useAuth();

  const [
    firstName,
    setFirstName,
  ] = useState('');

  const [
    lastName,
    setLastName,
  ] = useState('');

  const [
    email,
    setEmail,
  ] = useState('');

  const [
    phone,
    setPhone,
  ] = useState('');

  const [
    password,
    setPassword,
  ] = useState('');

  const [
    confirmPassword,
    setConfirmPassword,
  ] = useState('');

  const [
    termsAccepted,
    setTermsAccepted,
  ] = useState(false);

  const [
    privacyAccepted,
    setPrivacyAccepted,
  ] = useState(false);

  const [
    touched,
    setTouched,
  ] =
    useState<TouchedState>({});

  const [
    submitting,
    setSubmitting,
  ] = useState(false);

  const [
    formError,
    setFormError,
  ] =
    useState<string | null>(
      null,
    );

  const errors =
    useMemo(() => {
      const next: Partial<
        Record<
          FieldName,
          string
        >
      > = {};

      if (
        !firstName.trim()
      ) {
        next.firstName =
          'Enter your first name.';
      }

      if (
        !lastName.trim()
      ) {
        next.lastName =
          'Enter your last name.';
      }

      if (!email.trim()) {
        next.email =
          'Enter your email address.';
      } else if (
        !validateEmail(email)
      ) {
        next.email =
          'Enter a valid email address.';
      }

      if (
        !validatePhone(phone)
      ) {
        next.phone =
          'Use 07XXXXXXXX or +2567XXXXXXXX.';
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
        password !==
        confirmPassword
      ) {
        next.confirmPassword =
          'Passwords do not match.';
      }

      return next;
    }, [
      confirmPassword,
      email,
      firstName,
      lastName,
      password,
      phone,
    ]);

  const formValid =
    Object.keys(errors)
      .length === 0 &&
    termsAccepted &&
    privacyAccepted;

  function touch(
    field: FieldName,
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
      !formValid
    ) {
      setTouched({
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        password: true,
        confirmPassword: true,
      });

      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      const normalizedEmail =
  email.trim().toLowerCase();

await registerClient({
  firstName:
    firstName.trim(),

  lastName:
    lastName.trim(),

  email:
    normalizedEmail,

  phone:
    normalizePhone(
      phone,
    ),

  password,

  termsAccepted: true,
  privacyAccepted: true,
});

/*
 * Reuse the application's canonical login
 * path so AuthContext state + SecureStore
 * persistence are established together.
 */
await signIn(
  normalizedEmail,
  password,
);

router.replace(
  '/(client)/caretake',
);
    } catch (error) {
      setFormError(
        getErrorMessage(
          error,
        ),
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
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={
            false
          }
          contentContainerStyle={
            styles.content
          }
        >
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.replace(
                '/welcome',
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
              ‹ Back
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
              Create your account
            </Text>

            <Text
              style={
                styles.subtitle
              }
            >
              Set up your Client
              account to arrange and
              manage care.
            </Text>
          </View>

          {formError ? (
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
                {formError}
              </Text>
            </View>
          ) : null}

          <View
            style={styles.form}
          >
            <View
              style={styles.nameRow}
            >
              <View
                style={
                  styles.nameField
                }
              >
                <Field
                  label="First name"
                  value={firstName}
                  onChangeText={
                    setFirstName
                  }
                  onBlur={() =>
                    touch(
                      'firstName',
                    )
                  }
                  error={
                    touched.firstName
                      ? errors.firstName
                      : undefined
                  }
                  autoCapitalize="words"
                  autoComplete="given-name"
                />
              </View>

              <View
                style={
                  styles.nameField
                }
              >
                <Field
                  label="Last name"
                  value={lastName}
                  onChangeText={
                    setLastName
                  }
                  onBlur={() =>
                    touch(
                      'lastName',
                    )
                  }
                  error={
                    touched.lastName
                      ? errors.lastName
                      : undefined
                  }
                  autoCapitalize="words"
                  autoComplete="family-name"
                />
              </View>
            </View>

            <Field
              label="Email"
              value={email}
              onChangeText={
                setEmail
              }
              onBlur={() =>
                touch('email')
              }
              error={
                touched.email
                  ? errors.email
                  : undefined
              }
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
            />

            <Field
              label="Phone number"
              hint="Optional for now. Required before your first booking."
              value={phone}
              onChangeText={
                setPhone
              }
              onBlur={() =>
                touch('phone')
              }
              error={
                touched.phone
                  ? errors.phone
                  : undefined
              }
              keyboardType="phone-pad"
              autoComplete="tel"
              placeholder="07XXXXXXXX"
            />

            <Field
              label="Password"
              hint="Use a passphrase of at least 15 characters."
              value={password}
              onChangeText={
                setPassword
              }
              onBlur={() =>
                touch(
                  'password',
                )
              }
              error={
                touched.password
                  ? errors.password
                  : undefined
              }
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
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
                touch(
                  'confirmPassword',
                )
              }
              error={
                touched.confirmPassword
                  ? errors.confirmPassword
                  : undefined
              }
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
            />

            <ConsentRow
              checked={
                termsAccepted
              }
              onPress={() =>
                setTermsAccepted(
                  (current) =>
                    !current,
                )
              }
              prefix="I agree to the "
              action="Terms of Service"
            />

            <ConsentRow
              checked={
                privacyAccepted
              }
              onPress={() =>
                setPrivacyAccepted(
                  (current) =>
                    !current,
                )
              }
              prefix="I acknowledge the "
              action="Privacy Policy"
            />

            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled:
                  !formValid ||
                  submitting,
              }}
              disabled={
                !formValid ||
                submitting
              }
              onPress={() =>
                void submit()
              }
              style={({ pressed }) => [
                styles.submitButton,

                (!formValid ||
                  submitting) &&
                  styles.submitDisabled,

                pressed &&
                  formValid &&
                  !submitting &&
                  styles.submitPressed,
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
                    styles.submitText
                  }
                >
                  Create account
                </Text>
              )}
            </Pressable>

            <View
              style={
                styles.signInRow
              }
            >
              <Text
                style={
                  styles.signInPrompt
                }
              >
                Already have an
                account?
              </Text>

              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.replace(
                    '/login',
                  )
                }
              >
                <Text
                  style={
                    styles.signInLink
                  }
                >
                  Sign in
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChangeText(
    value: string,
  ): void;
  onBlur(): void;
  placeholder?: string;
  keyboardType?:
    | 'default'
    | 'email-address'
    | 'phone-pad';
  secureTextEntry?: boolean;
  autoCapitalize?:
    | 'none'
    | 'sentences'
    | 'words'
    | 'characters';
  autoCorrect?: boolean;
  autoComplete?:
    | 'email'
    | 'tel'
    | 'given-name'
    | 'family-name'
    | 'new-password';
}

function Field({
  label,
  hint,
  error,
  ...inputProps
}: FieldProps) {
  return (
    <View
      style={
        styles.fieldContainer
      }
    >
      <Text
        style={styles.label}
      >
        {label}
      </Text>

      <TextInput
        {...inputProps}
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
          style={styles.fieldError}
        >
          {error}
        </Text>
      ) : hint ? (
        <Text
          style={styles.hint}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function ConsentRow({
  checked,
  onPress,
  prefix,
  action,
}: {
  checked: boolean;
  onPress(): void;
  prefix: string;
  action: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{
        checked,
      }}
      onPress={onPress}
      style={styles.consentRow}
    >
      <View
        style={[
          styles.checkbox,
          checked &&
            styles.checkboxChecked,
        ]}
      >
        {checked ? (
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
          styles.consentText
        }
      >
        {prefix}
        <Text
          style={
            styles.consentAction
          }
        >
          {action}
        </Text>
      </Text>
    </Pressable>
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
      maxWidth: 620,
      alignSelf: 'center',
      paddingHorizontal: 22,
      paddingTop: 8,
      paddingBottom: 44,
    },

    backButton: {
      alignSelf: 'flex-start',
      minHeight: 44,
      justifyContent:
        'center',
    },

    backText: {
      color:
        theme.colors.primary,
      fontSize: 15,
      fontWeight: '700',
    },

    header: {
      marginTop: 18,
      marginBottom: 26,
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
      lineHeight: 40,
      fontWeight: '800',
      letterSpacing: -1,
    },

    subtitle: {
      marginTop: 10,
      color:
        theme.colors.muted,
      fontSize: 15,
      lineHeight: 22,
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

    nameRow: {
      flexDirection: 'row',
      gap: 12,
    },

    nameField: {
      flex: 1,
    },

    fieldContainer: {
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
      paddingHorizontal: 15,
      borderRadius: 14,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.card,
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

    consentRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 11,
      minHeight: 44,
    },

    checkbox: {
      width: 22,
      height: 22,
      marginTop: 1,
      alignItems: 'center',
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

    consentText: {
      flex: 1,
      color:
        theme.colors.muted,
      fontSize: 13,
      lineHeight: 20,
    },

    consentAction: {
      color:
        theme.colors.primary,
      fontWeight: '700',
    },

    submitButton: {
      minHeight: 54,
      marginTop: 4,
      alignItems: 'center',
      justifyContent:
        'center',
      borderRadius: 16,
      backgroundColor:
        theme.colors.primary,
    },

    submitDisabled: {
      opacity: 0.45,
    },

    submitPressed: {
      opacity: 0.85,
    },

    submitText: {
      color:
        theme.colors.midnight,
      fontSize: 16,
      fontWeight: '800',
    },

    signInRow: {
      flexDirection: 'row',
      justifyContent:
        'center',
      alignItems: 'center',
      gap: 6,
      paddingTop: 5,
    },

    signInPrompt: {
      color:
        theme.colors.muted,
      fontSize: 14,
    },

    signInLink: {
      color:
        theme.colors.primary,
      fontSize: 14,
      fontWeight: '800',
    },
  });