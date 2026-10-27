import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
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
  useRouter,
} from 'expo-router';

import {
  useAuth,
} from '@/context/auth-context';

import {
  startClientRegistration,
  verifyClientRegistration,
} from '@/lib/client-registration-api';

type Step =
  | 'DETAILS'
  | 'VERIFY';

function validUgandaPhone(
  value: string,
) {
  const clean =
    value.replace(
      /[\s()-]/g,
      '',
    );

  return (
    /^07\d{8}$/.test(
      clean,
    ) ||
    /^\+2567\d{8}$/.test(
      clean,
    )
  );
}

export default function RegisterScreen() {
  const router =
    useRouter();

  const {
    signIn,
  } =
    useAuth();

  const [step, setStep] =
    useState<Step>(
      'DETAILS',
    );

  const [firstName, setFirstName] =
    useState('');

  const [lastName, setLastName] =
    useState('');

  const [email, setEmail] =
    useState('');

  const [phone, setPhone] =
    useState('');

  const [password, setPassword] =
    useState('');

  const [
    confirmPassword,
    setConfirmPassword,
  ] =
    useState('');

  const [terms, setTerms] =
    useState(false);

  const [privacy, setPrivacy] =
    useState(false);

  const [
    registrationId,
    setRegistrationId,
  ] =
    useState('');

  const [code, setCode] =
    useState('');

  const [
    resendSeconds,
    setResendSeconds,
  ] =
    useState(0);

  const [
    developmentCode,
    setDevelopmentCode,
  ] =
    useState('');

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState('');

  useEffect(() => {
    if (
      resendSeconds <= 0
    ) {
      return;
    }

    const timer =
      setInterval(
        () =>
          setResendSeconds(
            value =>
              Math.max(
                0,
                value - 1,
              ),
          ),
        1000,
      );

    return () =>
      clearInterval(timer);
  }, [resendSeconds]);

  const emailClean =
    useMemo(
      () =>
        email
          .trim()
          .toLowerCase(),
      [email],
    );

  function validateDetails() {
    if (
      !firstName.trim() ||
      !lastName.trim()
    ) {
      return 'Enter your first and last name.';
    }

    if (
      !/^\S+@\S+\.\S+$/.test(
        emailClean,
      )
    ) {
      return 'Enter a valid email address.';
    }

    if (
      !validUgandaPhone(
        phone,
      )
    ) {
      return 'Enter a valid Uganda mobile number such as 0700000000 or +256700000000.';
    }

    if (
      password.length <
      8
    ) {
      return 'Password must contain at least 8 characters.';
    }

    if (
      password !==
      confirmPassword
    ) {
      return 'Passwords do not match.';
    }

    if (!terms) {
      return 'You must accept the Terms of Service.';
    }

    if (!privacy) {
      return 'You must accept the Privacy Policy.';
    }

    return null;
  }

  async function sendCode() {
    if (busy) return;

    const validation =
      validateDetails();

    if (validation) {
      setError(
        validation,
      );
      return;
    }

    setBusy(true);
    setError('');

    try {
      const response =
        await startClientRegistration({
          firstName:
            firstName.trim(),
          lastName:
            lastName.trim(),
          email:
            emailClean,
          phone:
            phone.trim(),
          password,
          termsAccepted:
            true,
          privacyAccepted:
            true,
        });

      setRegistrationId(
        response.data.registrationId,
      );

      setDevelopmentCode(
        response.data.developmentCode ??
        '',
      );

      setResendSeconds(
        response.data.resendAfterSeconds ??
        60,
      );

      setCode('');
      setStep('VERIFY');
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Could not start registration.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (
      busy ||
      resendSeconds > 0
    ) {
      return;
    }

    await sendCode();
  }

  async function verify() {
    if (busy) return;

    if (
      !/^\d{6}$/.test(
        code.trim(),
      )
    ) {
      setError(
        'Enter the 6-digit verification code.',
      );
      return;
    }

    setBusy(true);
    setError('');

    try {
      await verifyClientRegistration(
        registrationId,
        code,
      );

      /*
       * Verification creates the account. Sign in through the normal
       * auth context immediately afterwards so session persistence,
       * refresh-token storage and role routing use the same proven path
       * as every later login.
       */
      const session =
        await signIn(
          emailClean,
          password,
        );

      if (
        session.user.role !==
        'CLIENT'
      ) {
        throw new Error(
          'The new account is not a client account.',
        );
      }

      router.replace(
        '/(client)/home',
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Registration verification failed.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (
    step === 'VERIFY'
  ) {
    return (
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={
          Platform.OS ===
          'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={
            styles.content
          }
        >
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              setError('');
              setStep('DETAILS');
            }}
          >
            <Text style={styles.back}>
              ‹ Edit details
            </Text>
          </Pressable>

          <Text style={styles.title}>
            Verify your phone
          </Text>

          <Text style={styles.body}>
            We sent a 6-digit verification code to {phone.trim()}.
          </Text>

          {developmentCode ? (
            <View style={styles.devBox}>
              <Text style={styles.devTitle}>
                Development only
              </Text>

              <Text style={styles.devText}>
                Verification code: {developmentCode}
              </Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>
              Verification code
            </Text>

            <TextInput
              value={code}
              onChangeText={value =>
                setCode(
                  value
                    .replace(
                      /\D/g,
                      '',
                    )
                    .slice(
                      0,
                      6,
                    ),
                )
              }
              maxLength={6}
              keyboardType="number-pad"
              placeholder="123456"
              style={styles.codeInput}
              textAlign="center"
            />

            {error ? (
              <Text
                accessibilityRole="alert"
                style={styles.error}
              >
                {error}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={[
                styles.primary,
                busy &&
                  styles.disabled,
              ]}
              onPress={() =>
                void verify()
              }
            >
              <Text style={styles.primaryText}>
                {busy
                  ? 'Verifying…'
                  : 'Verify & create account'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={
                busy ||
                resendSeconds > 0
              }
              style={styles.secondary}
              onPress={() =>
                void resend()
              }
            >
              <Text style={styles.secondaryText}>
                {resendSeconds > 0
                  ? `Resend code in ${resendSeconds}s`
                  : 'Resend verification code'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.safe}
      behavior={
        Platform.OS === 'ios'
          ? 'padding'
          : undefined
      }
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={
          styles.content
        }
      >
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.replace(
              '/(auth)/login',
            )
          }
        >
          <Text style={styles.back}>
            ‹ Back to sign in
          </Text>
        </Pressable>

        <Text style={styles.title}>
          Create client account
        </Text>

        <Text style={styles.body}>
          Create your CareTake client account, then verify your Uganda mobile number.
        </Text>

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.half}>
              <Text style={styles.label}>
                First name
              </Text>

              <TextInput
                value={firstName}
                onChangeText={
                  setFirstName
                }
                autoCapitalize="words"
                style={styles.input}
              />
            </View>

            <View style={styles.half}>
              <Text style={styles.label}>
                Last name
              </Text>

              <TextInput
                value={lastName}
                onChangeText={
                  setLastName
                }
                autoCapitalize="words"
                style={styles.input}
              />
            </View>
          </View>

          <Text style={styles.label}>
            Email
          </Text>

          <TextInput
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <Text style={styles.label}>
            Uganda mobile number
          </Text>

          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="0700000000"
            style={styles.input}
          />

          <Text style={styles.label}>
            Password
          </Text>

          <TextInput
            value={password}
            onChangeText={
              setPassword
            }
            secureTextEntry
            autoCapitalize="none"
            placeholder="At least 8 characters"
            style={styles.input}
          />

          <Text style={styles.label}>
            Confirm password
          </Text>

          <TextInput
            value={
              confirmPassword
            }
            onChangeText={
              setConfirmPassword
            }
            secureTextEntry
            autoCapitalize="none"
            placeholder="Repeat password"
            style={styles.input}
          />

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{
              checked: terms,
            }}
            style={styles.checkRow}
            onPress={() =>
              setTerms(
                value =>
                  !value,
              )
            }
          >
            <View
              style={[
                styles.checkbox,
                terms &&
                  styles.checkboxOn,
              ]}
            >
              <Text style={styles.checkmark}>
                {terms
                  ? '✓'
                  : ''}
              </Text>
            </View>

            <Text style={styles.checkText}>
              I accept the Terms of Service
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{
              checked:
                privacy,
            }}
            style={styles.checkRow}
            onPress={() =>
              setPrivacy(
                value =>
                  !value,
              )
            }
          >
            <View
              style={[
                styles.checkbox,
                privacy &&
                  styles.checkboxOn,
              ]}
            >
              <Text style={styles.checkmark}>
                {privacy
                  ? '✓'
                  : ''}
              </Text>
            </View>

            <Text style={styles.checkText}>
              I acknowledge the Privacy Policy
            </Text>
          </Pressable>

          {error ? (
            <Text
              accessibilityRole="alert"
              style={styles.error}
            >
              {error}
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={[
              styles.primary,
              busy &&
                styles.disabled,
            ]}
            onPress={() =>
              void sendCode()
            }
          >
            <Text style={styles.primaryText}>
              {busy
                ? 'Sending code…'
                : 'Continue & verify phone'}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.help}>
          Already have an account?
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.replace(
              '/(auth)/login',
            )
          }
        >
          <Text style={styles.loginLink}>
            Sign in
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        '#F7F8FA',
    },

    content: {
      flexGrow: 1,
      paddingHorizontal: 22,
      paddingVertical: 28,
      justifyContent:
        'center',
    },

    back: {
      marginBottom: 24,
      color: '#16697A',
      fontWeight: '700',
      fontSize: 15,
    },

    title: {
      color: '#111827',
      fontSize: 30,
      lineHeight: 36,
      fontWeight: '800',
    },

    body: {
      marginTop: 8,
      color: '#4B5563',
      fontSize: 16,
      lineHeight: 24,
    },

    card: {
      marginTop: 22,
      padding: 20,
      gap: 10,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: '#E5E7EB',
      backgroundColor: '#FFFFFF',
    },

    row: {
      flexDirection: 'row',
      gap: 10,
    },

    half: {
      flex: 1,
    },

    label: {
      marginTop: 7,
      color: '#374151',
      fontWeight: '700',
      fontSize: 14,
    },

    input: {
      minHeight: 50,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: '#D1D5DB',
      backgroundColor: '#FFFFFF',
      color: '#111827',
      fontSize: 16,
    },

    codeInput: {
      minHeight: 58,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: '#D1D5DB',
      backgroundColor: '#FFFFFF',
      color: '#111827',
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: 8,
    },

    checkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 5,
    },

    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: '#9CA3AF',
      alignItems: 'center',
      justifyContent: 'center',
    },

    checkboxOn: {
      borderColor: '#16697A',
      backgroundColor: '#16697A',
    },

    checkmark: {
      color: '#FFFFFF',
      fontWeight: '900',
    },

    checkText: {
      flex: 1,
      color: '#374151',
      fontSize: 14,
    },

    primary: {
      minHeight: 52,
      marginTop: 10,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 18,
      borderRadius: 14,
      backgroundColor: '#16697A',
    },

    primaryText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '800',
    },

    secondary: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },

    secondaryText: {
      color: '#16697A',
      fontWeight: '700',
    },

    disabled: {
      opacity: 0.55,
    },

    error: {
      color: '#B42318',
      fontSize: 14,
      lineHeight: 20,
    },

    devBox: {
      marginTop: 16,
      padding: 14,
      borderRadius: 12,
      backgroundColor: '#FFF7ED',
      borderWidth: 1,
      borderColor: '#FDBA74',
    },

    devTitle: {
      fontWeight: '800',
      color: '#9A3412',
    },

    devText: {
      marginTop: 4,
      color: '#9A3412',
    },

    help: {
      marginTop: 18,
      textAlign: 'center',
      color: '#6B7280',
    },

    loginLink: {
      marginTop: 6,
      textAlign: 'center',
      color: '#16697A',
      fontWeight: '800',
    },
  });
