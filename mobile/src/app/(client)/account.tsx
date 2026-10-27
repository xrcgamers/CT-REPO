import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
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
} from 'expo-router';

import {
  useAuth,
} from '@/context/auth-context';
import {
  completePhonePasswordChange,
  startPhonePasswordChange,
  verifyPhonePasswordChange,
} from '@/lib/account-security-api';
import {
  getUserErrorMessage,
} from '@/lib/user-error';

type AccountItem = {
  title: string;
  detail: string;
  route:
    | '/(client)/profile'
    | '/(client)/care-circle'
    | '/(client)/recipients'
    | '/(client)/locations'
    | '/(client)/accessibility'
    | '/(client)/safety'
    | '/(client)/about'
    | '/(client)/contracts';
};

const accountItems:
  AccountItem[] = [
    {
      title: 'Recurring care',
      detail: 'Review contract requests, caretaker confirmation, active care and contract history.',
      route: '/(client)/contracts',
    },
    {
      title: 'Care Circle',
      detail:
        'Invite family to share care for the people you support.',
      route: '/(client)/care-circle',
    },
    {
      title: 'Profile',
      detail:
        'Your name and contact information.',
      route: '/(client)/profile',
    },
    {
      title: 'Care recipients',
      detail:
        'People you arrange care for.',
      route: '/(client)/recipients',
    },
    {
      title: 'Saved locations',
      detail:
        'Places you commonly use for care.',
      route: '/(client)/locations',
    },
    {
      title: 'Accessibility',
      detail:
        'Text, contrast, motion and assistive preferences.',
      route:
        '/(client)/accessibility',
    },
    {
      title: 'Safety Center',
      detail:
        'Review problem reports and safety incidents.',
      route: '/(client)/safety',
    },
    {
      title: 'About CareTake',
      detail:
        'Understand the services and care scope.',
      route: '/(client)/about',
    },
  ];

export default function AccountScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const {
    session,
    signOut,
  } = useAuth();

  const user =
    session?.user as any;

  const [
    securityOpen,
    setSecurityOpen,
  ] = useState(false);

  const [step, setStep] =
    useState<
      'idle' | 'code' | 'password'
    >('idle');

  const [code, setCode] =
    useState('');

  const [token, setToken] =
    useState('');

  const [password, setPassword] =
    useState('');

  const [confirm, setConfirm] =
    useState('');

  const [busy, setBusy] =
    useState(false);

  const [message, setMessage] =
    useState('');

  const [error, setError] =
    useState('');

  async function start() {
    setBusy(true);
    setError('');

    try {
      const response =
        await startPhonePasswordChange();

      setMessage(
        response.message ||
          'We sent a security code to your verified phone number.',
      );

      setStep('code');
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not send the security code. Please try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!/^\d{6}$/.test(code)) {
      setError(
        'Enter the 6-digit security code sent to your phone.',
      );
      return;
    }

    setBusy(true);
    setError('');

    try {
      const response =
        await verifyPhonePasswordChange(
          code,
        );

      setToken(
        response.data.changeToken,
      );

      setStep('password');

      setMessage(
        'Phone number verified. Choose your new password.',
      );
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not verify that code. Check the code and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function change() {
    if (
      password.length < 15 ||
      password.length > 128
    ) {
      setError(
        'Choose a password between 15 and 128 characters.',
      );
      return;
    }

    if (password !== confirm) {
      setError(
        'The passwords do not match. Enter the same password in both fields.',
      );
      return;
    }

    setBusy(true);
    setError('');

    try {
      const response =
        await completePhonePasswordChange(
          token,
          password,
        );

      setMessage(
        response.message ||
          'Your password was changed. Other signed-in devices have been signed out.',
      );

      setStep('idle');
      setCode('');
      setPassword('');
      setConfirm('');
    } catch (e: unknown) {
      setError(
        getUserErrorMessage(
          e,
          'We could not change your password. Please request a new security code and try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await signOut();

    router.replace(
      '/(auth)/login',
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={
        styles.content
      }
      showsVerticalScrollIndicator={
        false
      }
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          ACCOUNT
        </Text>

        <Text style={styles.title}>
          {user?.firstName
            ? `${user.firstName}'s account`
            : 'Your account'}
        </Text>

        <Text style={styles.subtitle}>
          People, places, profile,
          security and CareTake safety
          tools.
        </Text>
      </View>

      <View style={styles.identity}>
        <View style={styles.avatar}>
          <Text
            style={styles.avatarText}
          >
            {(user?.firstName ??
              'C')
              .slice(0, 1)
              .toUpperCase()}
          </Text>
        </View>

        <View style={styles.flex}>
          <Text
            style={styles.identityName}
          >
            {[
              user?.firstName,
              user?.lastName,
            ]
              .filter(Boolean)
              .join(' ') ||
              'CareTake Client'}
          </Text>

          <Text
            style={styles.identityMeta}
          >
            {user?.phone ??
              user?.email ??
              'Client account'}
          </Text>
        </View>
      </View>

      <View style={styles.menu}>
        {accountItems.map(item => (
          <Pressable
            key={item.route}
            accessibilityRole="button"
            onPress={() =>
              router.push(
                item.route as any,
              )
            }
            style={styles.menuRow}
          >
            <View style={styles.flex}>
              <Text
                style={
                  styles.menuTitle
                }
              >
                {item.title}
              </Text>

              <Text
                style={
                  styles.menuDetail
                }
              >
                {item.detail}
              </Text>
            </View>

            <Text
              style={styles.chevron}
            >
              ›
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{
          expanded: securityOpen,
        }}
        onPress={() =>
          setSecurityOpen(
            value => !value,
          )
        }
        style={styles.securityHeader}
      >
        <View style={styles.flex}>
          <Text
            style={styles.sectionTitle}
          >
            Account security
          </Text>

          <Text style={styles.helper}>
            Password changes require
            verification using your
            registered phone.
          </Text>
        </View>

        <Text style={styles.chevron}>
          {securityOpen
            ? '⌃'
            : '⌄'}
        </Text>
      </Pressable>

      {securityOpen ? (
        <View style={styles.securityCard}>
          <Text style={styles.label}>
            LOGIN
          </Text>

          <Text style={styles.value}>
            {user?.email
              ? 'Email or phone'
              : 'Phone'}
          </Text>

          <Text style={styles.label}>
            VERIFIED PHONE
          </Text>

          <Text style={styles.value}>
            {user?.phone ||
              'Phone number missing'}
          </Text>

          {step === 'idle' ? (
            <Pressable
              style={styles.primary}
              disabled={
                busy ||
                !user?.phone
              }
              onPress={() =>
                void start()
              }
            >
              {busy ? (
                <ActivityIndicator
                  color={
                    theme.colors
                      .textInverse
                  }
                />
              ) : (
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  Change password
                </Text>
              )}
            </Pressable>
          ) : null}

          {step === 'code' ? (
            <>
              <TextInput
                value={code}
                onChangeText={value =>
                  setCode(
                    value
                      .replace(
                        /\D/g,
                        '',
                      )
                      .slice(0, 6),
                  )
                }
                keyboardType="number-pad"
                placeholder="6-digit security code"
                placeholderTextColor={
                  theme.colors
                    .textSecondary
                }
                style={styles.input}
              />

              <Pressable
                style={styles.primary}
                disabled={busy}
                onPress={() =>
                  void verify()
                }
              >
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  Verify code
                </Text>
              </Pressable>

              <Pressable
                disabled={busy}
                onPress={() =>
                  void start()
                }
                style={
                  styles.textButton
                }
              >
                <Text
                  style={styles.link}
                >
                  Send a new code
                </Text>
              </Pressable>
            </>
          ) : null}

          {step === 'password' ? (
            <>
              <TextInput
                value={password}
                onChangeText={
                  setPassword
                }
                secureTextEntry
                placeholder="New password (15–128 characters)"
                placeholderTextColor={
                  theme.colors
                    .textSecondary
                }
                style={styles.input}
              />

              <TextInput
                value={confirm}
                onChangeText={
                  setConfirm
                }
                secureTextEntry
                placeholder="Confirm new password"
                placeholderTextColor={
                  theme.colors
                    .textSecondary
                }
                style={styles.input}
              />

              <Pressable
                style={styles.primary}
                disabled={busy}
                onPress={() =>
                  void change()
                }
              >
                <Text
                  style={
                    styles.primaryText
                  }
                >
                  Save new password
                </Text>
              </Pressable>
            </>
          ) : null}

          {error ? (
            <Text
              style={styles.error}
            >
              {error}
            </Text>
          ) : null}

          {message ? (
            <Text
              style={styles.success}
            >
              {message}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Pressable
        onPress={() =>
          void logout()
        }
        style={styles.logout}
      >
        <Text
          style={styles.logoutText}
        >
          Log out
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },

    content: {
      paddingBottom: 110,
    },

    header: {
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: 18,
    },

    eyebrow: {
      ...theme.typography.label,
      color: theme.colors.primary,
    },

    title: {
      ...theme.typography.titleLarge,
      color: theme.colors.text,
      marginTop: 4,
    },

    subtitle: {
      ...theme.typography.body,
      color:
        theme.colors.textSecondary,
      marginTop: 5,
    },

    identity: {
      marginHorizontal: 20,
      marginBottom: 14,
      padding: 16,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },

    avatar: {
      width: 54,
      height: 54,
      borderRadius: 18,
      backgroundColor:
        theme.colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },

    avatarText: {
      ...theme.typography.title,
      color: theme.colors.primary,
    },

    identityName: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    identityMeta: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 3,
    },

    flex: {
      flex: 1,
      minWidth: 0,
    },

    menu: {
      marginHorizontal: 20,
      borderRadius:
        theme.radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      backgroundColor:
        theme.colors.surface,
    },

    menuRow: {
      minHeight: 72,
      paddingHorizontal: 16,
      paddingVertical: 13,
      borderBottomWidth:
        StyleSheet.hairlineWidth,
      borderBottomColor:
        theme.colors.divider,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },

    menuTitle: {
      ...theme.typography.bodyMedium,
      color: theme.colors.text,
    },

    menuDetail: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 3,
    },

    chevron: {
      ...theme.typography.title,
      color:
        theme.colors.textTertiary,
    },

    securityHeader: {
      margin: 20,
      marginBottom: 10,
      minHeight: 68,
      padding: 16,
      borderRadius:
        theme.radius.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
    },

    sectionTitle: {
      ...theme.typography.headline,
      color: theme.colors.text,
    },

    helper: {
      ...theme.typography.caption,
      color:
        theme.colors.textSecondary,
      marginTop: 3,
    },

    securityCard: {
      marginHorizontal: 20,
      padding: 17,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      gap: 10,
    },

    label: {
      ...theme.typography.label,
      color:
        theme.colors.textTertiary,
      marginTop: 4,
    },

    value: {
      ...theme.typography.bodyMedium,
      color: theme.colors.text,
    },

    input: {
      ...theme.typography.body,
      color: theme.colors.text,
      backgroundColor:
        theme.colors.background,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      borderRadius:
        theme.radius.sm,
      padding: 13,
    },

    primary: {
      minHeight:
        theme.touch.comfortable,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
      paddingHorizontal: 16,
    },

    primaryText: {
      ...theme.typography.button,
      color:
        theme.colors.textInverse,
    },

    textButton: {
      minHeight:
        theme.touch.minimum,
      alignItems: 'center',
      justifyContent: 'center',
    },

    link: {
      ...theme.typography.button,
      color: theme.colors.primary,
    },

    error: {
      ...theme.typography.body,
      color: theme.colors.danger,
    },

    success: {
      ...theme.typography.body,
      color: theme.colors.success,
    },

    logout: {
      marginHorizontal: 20,
      minHeight:
        theme.touch.comfortable,
      borderRadius:
        theme.radius.md,
      borderWidth: 1,
      borderColor:
        theme.colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
    },

    logoutText: {
      ...theme.typography.button,
      color: theme.colors.danger,
    },
  }); }