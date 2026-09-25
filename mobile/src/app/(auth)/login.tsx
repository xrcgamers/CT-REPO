import { typography as careTypography } from '@/design/typography';
import { useMemo, useRef, useState } from 'react';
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
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaretakeLogo } from '@/components/caretake-logo';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api';
import {
  validateIdentifier,
  validateLoginPassword,
} from '@/lib/auth-validation';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

type Touched = {
  identifier: boolean;
  password: boolean;
};

export default function LoginScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const { signIn } = useAuth();
  const passwordRef = useRef<TextInput>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<Touched>({
    identifier: false,
    password: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const identifierError = validateIdentifier(identifier);
  const passwordError = validateLoginPassword(password);
  const formValid = !identifierError && !passwordError;

  const visibleIdentifierError =
    touched.identifier && identifierError ? identifierError : null;
  const visiblePasswordError =
    touched.password && passwordError ? passwordError : null;

  const submitLabel = useMemo(
    () => (submitting ? 'Signing in…' : 'Sign in'),
    [submitting],
  );

  async function handleSubmit() {
    setTouched({ identifier: true, password: true });
    setServerError(null);

    if (!formValid || submitting) return;

    setSubmitting(true);

    try {
      const session = await signIn(identifier, password);

      if (session.user.role === 'CARETAKER') {
        router.replace('/(caretaker)/caretake');
      } else {
        router.replace('/(client)/home');
      }
    } catch (error) {
      if (error instanceof ApiError) {
        if (
          error.status === 401 &&
          error.message.toLowerCase().includes('invalid credentials')
        ) {
          setServerError(
            'The email/phone or password is incorrect. Please try again.',
          );
        } else if (error.status === 401) {
          setServerError(error.message);
        } else if (error.status === 0) {
          setServerError(error.message);
        } else {
          setServerError('We could not sign you in. Please try again.');
        }
      } else {
        setServerError('We could not sign you in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <CaretakeLogo size={72} showWordmark />

            <View style={styles.heading}>
              <Text style={styles.title}>Welcome back</Text>
              <Text style={styles.subtitle}>
                Sign in to your Caretake account.
              </Text>
            </View>

            {serverError ? (
              <View
                accessibilityRole="alert"
                style={styles.serverError}
              >
                <Text style={styles.serverErrorText}>{serverError}</Text>
              </View>
            ) : null}

            <View style={styles.form}>
              <View>
                <Text style={styles.label}>Email or phone number</Text>
                <TextInput
                  accessibilityLabel="Email or phone number"
                  accessibilityHint="Enter the email address or Uganda phone number on your Caretake account"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="next"
                  value={identifier}
                  onChangeText={(value) => {
                    setIdentifier(value);
                    setServerError(null);
                  }}
                  onBlur={() =>
                    setTouched((value) => ({ ...value, identifier: true }))
                  }
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  placeholder="name@example.com or 07XXXXXXXX"
                  placeholderTextColor={theme.colors.textSecondary}
                  style={[
                    styles.input,
                    visibleIdentifierError && styles.inputInvalid,
                  ]}
                />
                {visibleIdentifierError ? (
                  <Text style={styles.errorText}>{visibleIdentifierError}</Text>
                ) : (
                  <Text style={styles.helper}>
                    You can use the email or phone number registered with Caretake.
                  </Text>
                )}
              </View>

              <View>
                <Text style={styles.label}>Password</Text>
                <View
                  style={[
                    styles.passwordWrap,
                    visiblePasswordError && styles.inputInvalid,
                  ]}
                >
                  <TextInput
                    ref={passwordRef}
                    accessibilityLabel="Password"
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry={!showPassword}
                    returnKeyType="done"
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value);
                      setServerError(null);
                    }}
                    onBlur={() =>
                      setTouched((value) => ({ ...value, password: true }))
                    }
                    onSubmitEditing={handleSubmit}
                    placeholder="Enter your password"
                    placeholderTextColor={theme.colors.textSecondary}
                    style={styles.passwordInput}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                    hitSlop={10}
                    onPress={() => setShowPassword((value) => !value)}
                    style={styles.showButton}
                  >
                    <Text style={styles.showText}>
                      {showPassword ? 'Hide' : 'Show'}
                    </Text>
                  </Pressable>
                </View>
                {visiblePasswordError ? (
                  <Text style={styles.errorText}>{visiblePasswordError}</Text>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(auth)/forgot-password')}
                style={styles.forgot}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={!formValid || submitting}
                onPress={handleSubmit}
                style={({ pressed }) => [
                  styles.submit,
                  (!formValid || submitting) && styles.submitDisabled,
                  pressed && formValid && !submitting && styles.pressed,
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color={theme.colors.background} />
                ) : (
                  <Text style={styles.submitText}>{submitLabel}</Text>
                )}
              </Pressable>
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerMuted}>New to Caretake? </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(auth)/register')}
              >
                <Text style={styles.footerLink}>Create a client account</Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(auth)/activate-caretaker')}
              style={styles.activate}
            >
              <Text style={styles.activateText}>
                Activate a Caretaker account
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: theme.colors.background },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 22,
    paddingVertical: 30,
  },
  heading: { marginTop: 25, marginBottom: 24 },
  title: {
    ...careTypography.headline,
    color: theme.colors.text,
    textAlign: 'center',
  },
  subtitle: {
    ...careTypography.headline,
    marginTop: 8,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  serverError: {
    marginBottom: 18,
    padding: 13,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(231,76,60,0.55)',
    backgroundColor: 'rgba(231,76,60,0.10)',
  },
  serverErrorText: {
    ...careTypography.body,
    color: theme.colors.danger,
  },
  form: { gap: 17 },
  label: {
    ...careTypography.label,
    marginBottom: 8,
    color: theme.colors.textSecondary,
  },
  input: {
    ...careTypography.body,
    minHeight: 54,
    paddingHorizontal: 15,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    color: theme.colors.text,
  },
  passwordWrap: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  passwordInput: {
    ...careTypography.body,
    flex: 1,
    minHeight: 52,
    paddingLeft: 15,
    color: theme.colors.text,
  },
  showButton: {
    minWidth: 58,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  showText: {
    ...careTypography.body,
    color: theme.colors.primaryLight,
  },
  inputInvalid: { borderColor: theme.colors.danger },
  errorText: {
    ...careTypography.body,
    marginTop: 6,
    color: theme.colors.danger,
  },
  helper: {
    ...careTypography.caption,
    marginTop: 6,
    color: theme.colors.textSecondary,
  },
  forgot: {
    alignSelf: 'flex-end',
    minHeight: 38,
    justifyContent: 'center',
  },
  forgotText: {
    ...careTypography.body,
    color: theme.colors.primaryLight,
  },
  submit: {
    minHeight: 56,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  submitDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  submitText: {
    ...careTypography.body,
    color: theme.colors.textInverse,
  },
  footer: {
    marginTop: 25,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  footerMuted: {...careTypography.caption, color: theme.colors.textSecondary},
  footerLink: {
    ...careTypography.button,
    color: theme.colors.primaryLight,
  },
  activate: {
    marginTop: 17,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activateText: {
    ...careTypography.body,
    color: theme.colors.textSecondary,
    textDecorationLine: 'underline',
  },
}); }