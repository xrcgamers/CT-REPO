import {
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
  activateCaretaker,
} from '@/lib/auth-api';

export default function ActivateCaretakerScreen() {
  const router =
    useRouter();

  const [publicCode, setPublicCode] =
    useState('');

  const [code, setCode] =
    useState('');

  const [password, setPassword] =
    useState('');

  const [
    confirmPassword,
    setConfirmPassword,
  ] =
    useState('');

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState('');

  const [done, setDone] =
    useState(false);

  async function submit() {
    if (busy) return;

    setError('');

    const cleanPublicCode =
      publicCode
        .trim()
        .toUpperCase();

    const cleanCode =
      code.trim();

    if (!cleanPublicCode) {
      setError(
        'Enter the caretaker code provided by CareTake.',
      );
      return;
    }

    if (
      !/^\d{6}$/.test(
        cleanCode,
      )
    ) {
      setError(
        'Enter the 6-digit one-time activation code.',
      );
      return;
    }

    if (
      password.length < 8
    ) {
      setError(
        'Create a password with at least 8 characters.',
      );
      return;
    }

    if (
      password !==
      confirmPassword
    ) {
      setError(
        'Passwords do not match.',
      );
      return;
    }

    setBusy(true);

    try {
      await activateCaretaker(
        cleanPublicCode,
        cleanCode,
        password,
      );

      setDone(true);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Caretaker activation failed.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <View style={styles.safe}>
        <View style={styles.successCard}>
          <Text style={styles.title}>
            Account activated
          </Text>

          <Text style={styles.body}>
            Your CareTake caretaker account is ready. Sign in using your email or phone and the password you just created.
          </Text>

          <Pressable
            accessibilityRole="button"
            style={styles.primary}
            onPress={() =>
              router.replace(
                '/(auth)/login',
              )
            }
          >
            <Text style={styles.primaryText}>
              Go to sign in
            </Text>
          </Pressable>
        </View>
      </View>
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
        contentContainerStyle={
          styles.content
        }
        keyboardShouldPersistTaps="handled"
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
          Activate Caretaker account
        </Text>

        <Text style={styles.body}>
          Enter the CareTake caretaker code and one-time activation code sent after staff approval. Then create your password.
        </Text>

        <View style={styles.card}>
          <Text style={styles.label}>
            Caretaker code
          </Text>

          <TextInput
            value={publicCode}
            onChangeText={
              setPublicCode
            }
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="CT-123456"
            style={styles.input}
          />

          <Text style={styles.label}>
            One-time code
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
            keyboardType="number-pad"
            placeholder="123456"
            maxLength={6}
            style={styles.input}
          />

          <Text style={styles.label}>
            Create password
          </Text>

          <TextInput
            value={password}
            onChangeText={
              setPassword
            }
            secureTextEntry
            autoCapitalize="none"
            placeholder="At least 10 characters"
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
              void submit()
            }
          >
            <Text style={styles.primaryText}>
              {busy
                ? 'Activating…'
                : 'Create account & activate'}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.help}>
          If your code expired or you did not receive one, contact CareTake staff to issue a new activation code.
        </Text>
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
      marginBottom: 28,
      fontSize: 15,
      fontWeight: '700',
      color: '#16697A',
    },

    title: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: '800',
      color: '#111827',
    },

    body: {
      marginTop: 10,
      fontSize: 16,
      lineHeight: 24,
      color: '#4B5563',
    },

    card: {
      marginTop: 24,
      padding: 20,
      gap: 10,
      borderRadius: 20,
      backgroundColor:
        '#FFFFFF',
      borderWidth: 1,
      borderColor:
        '#E5E7EB',
    },

    successCard: {
      margin: 22,
      marginTop: 'auto',
      marginBottom: 'auto',
      padding: 24,
      borderRadius: 20,
      backgroundColor:
        '#FFFFFF',
      borderWidth: 1,
      borderColor:
        '#E5E7EB',
    },

    label: {
      marginTop: 8,
      fontSize: 14,
      fontWeight: '700',
      color: '#374151',
    },

    input: {
      minHeight: 50,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor:
        '#D1D5DB',
      borderRadius: 12,
      backgroundColor:
        '#FFFFFF',
      color: '#111827',
      fontSize: 16,
    },

    primary: {
      minHeight: 52,
      marginTop: 14,
      paddingHorizontal: 18,
      alignItems: 'center',
      justifyContent:
        'center',
      borderRadius: 14,
      backgroundColor:
        '#16697A',
    },

    disabled: {
      opacity: 0.55,
    },

    primaryText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '800',
    },

    error: {
      marginTop: 8,
      color: '#B42318',
      fontSize: 14,
      lineHeight: 20,
    },

    help: {
      marginTop: 18,
      textAlign: 'center',
      color: '#6B7280',
      fontSize: 13,
      lineHeight: 19,
    },
  });
