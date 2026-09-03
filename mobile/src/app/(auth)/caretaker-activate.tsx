import {
  router,
  useLocalSearchParams,
} from 'expo-router';
import {
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  activateCaretaker,
} from '@/lib/auth-api';

export default function CaretakerActivateScreen() {
  const params =
    useLocalSearchParams<{
      activationId?: string;
      code?: string;
    }>();

  const initialActivationId =
    useMemo(
      () =>
        typeof params.activationId ===
        'string'
          ? params.activationId
          : '',
      [
        params.activationId,
      ],
    );

  const initialCode =
    useMemo(
      () =>
        typeof params.code ===
        'string'
          ? params.code
          : '',
      [
        params.code,
      ],
    );

  const [
    activationId,
    setActivationId,
  ] =
    useState(
      initialActivationId,
    );

  const [
    code,
    setCode,
  ] =
    useState(
      initialCode,
    );

  const [
    password,
    setPassword,
  ] =
    useState('');

  const [
    confirmPassword,
    setConfirmPassword,
  ] =
    useState('');

  const [
    busy,
    setBusy,
  ] =
    useState(false);

  const [
    error,
    setError,
  ] =
    useState('');

  async function submit() {
    if (
      !activationId.trim() ||
      code.trim().length !==
        6
    ) {
      setError(
        'Enter the activation ID and 6-digit code from Caretake.',
      );
      return;
    }

    if (
      password.length <
      10
    ) {
      setError(
        'Password must contain at least 10 characters.',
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

    setBusy(
      true,
    );
    setError(
      '',
    );

    try {
      await activateCaretaker(
        activationId,
        code,
        password,
      );

      router.replace({
        pathname:
          '/(auth)/login',
      });
    } catch (
      error
    ) {
      setError(
        error instanceof
          Error
          ? error.message
          : 'Activation failed',
      );
    } finally {
      setBusy(
        false,
      );
    }
  }

  return (
    <SafeAreaView
      style={
        styles.safe
      }
    >
      <View
        style={
          styles.container
        }
      >
        <Text
          style={
            styles.title
          }
        >
          Activate caretaker
          account
        </Text>

        <Text
          style={
            styles.subtitle
          }
        >
          Use the activation
          details Caretake sent
          to your registered
          email.
        </Text>

        {error ? (
          <Text
            style={
              styles.error
            }
          >
            {error}
          </Text>
        ) : null}

        <TextInput
          value={
            activationId
          }
          onChangeText={
            setActivationId
          }
          autoCapitalize="none"
          placeholder="Activation ID"
          style={
            styles.input
          }
        />

        <TextInput
          value={
            code
          }
          onChangeText={
            setCode
          }
          keyboardType="number-pad"
          maxLength={
            6
          }
          placeholder="6-digit code"
          style={
            styles.input
          }
        />

        <TextInput
          value={
            password
          }
          onChangeText={
            setPassword
          }
          placeholder="Create password"
          secureTextEntry
          style={
            styles.input
          }
        />

        <TextInput
          value={
            confirmPassword
          }
          onChangeText={
            setConfirmPassword
          }
          placeholder="Confirm password"
          secureTextEntry
          style={
            styles.input
          }
        />

        <Pressable
          disabled={
            busy
          }
          onPress={
            submit
          }
          style={
            styles.primaryButton
          }
        >
          {busy ? (
            <ActivityIndicator />
          ) : (
            <Text
              style={
                styles.primaryButtonText
              }
            >
              Activate account
            </Text>
          )}
        </Pressable>

        <Pressable
          onPress={() =>
            router.replace(
              '/(auth)/login',
            )
          }
        >
          <Text
            style={
              styles.link
            }
          >
            Back to sign in
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex:
        1,
      backgroundColor:
        '#ffffff',
    },
    container: {
      flex:
        1,
      justifyContent:
        'center',
      padding:
        24,
      gap:
        14,
    },
    title: {
      fontSize:
        28,
      fontWeight:
        '700',
    },
    subtitle: {
      fontSize:
        16,
      color:
        '#6b7280',
      marginBottom:
        8,
    },
    input: {
      borderWidth:
        1,
      borderColor:
        '#d1d5db',
      borderRadius:
        10,
      paddingHorizontal:
        14,
      paddingVertical:
        13,
      fontSize:
        16,
    },
    primaryButton: {
      alignItems:
        'center',
      justifyContent:
        'center',
      minHeight:
        50,
      borderRadius:
        10,
      backgroundColor:
        '#111827',
    },
    primaryButtonText: {
      color:
        '#ffffff',
      fontSize:
        16,
      fontWeight:
        '700',
    },
    error: {
      color:
        '#b91c1c',
    },
    link: {
      textAlign:
        'center',
      marginTop:
        8,
    },
  });
