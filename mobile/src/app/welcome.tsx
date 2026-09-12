import {
  Redirect,
  router,
} from 'expo-router';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  CaretakeLogo,
} from '@/components/caretake-logo';
import {
  useAuth,
} from '@/context/auth-context';
import {
  mobileTheme as theme,
} from '@/design';

export default function WelcomeScreen() {
  const {
    ready,
    session,
  } = useAuth();

  if (!ready) {
    return null;
  }

  if (
    session?.user.role ===
    'CLIENT'
  ) {
    return (
      <Redirect
        href="/(client)/home"
      />
    );
  }

  if (
    session?.user.role ===
    'CARETAKER'
  ) {
    return (
      <Redirect
        href="/(caretaker)/caretake"
      />
    );
  }

  return (
    <SafeAreaView
      style={styles.safe}
    >
      <View style={styles.screen}>
        <View style={styles.hero}>
          <CaretakeLogo
            size={82}
          />

          <Text
            style={styles.title}
          >
            Care begins with
            trust.
          </Text>

          <Text
            style={styles.subtitle}
          >
            Book trusted care,
            follow it live, and
            stay connected with
            CareTake.
          </Text>
        </View>

        <View
          style={styles.actions}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create Client account"
            style={styles.primary}
            onPress={() =>
              router.push(
                '/(auth)/register',
              )
            }
          >
            <Text
              style={
                styles.primaryText
              }
            >
              Create Client
              account
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            style={
              styles.secondary
            }
            onPress={() =>
              router.push(
                '/(auth)/login',
              )
            }
          >
            <Text
              style={
                styles.secondaryText
              }
            >
              Sign in
            </Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles =
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor:
        theme.colors.background,
    },
    screen: {
      flex: 1,
      padding:
        theme.spacing.xl,
      justifyContent:
        'space-between',
    },
    hero: {
      flex: 1,
      alignItems: 'center',
      justifyContent:
        'center',
    },
    title: {
      ...theme.typography.pageTitle,
      marginTop:
        theme.spacing.xl,
      color: theme.colors.text,
      textAlign: 'center',
    },
    subtitle: {
      ...theme.typography.secondary,
      marginTop:
        theme.spacing.sm,
      maxWidth: 380,
      color:
        theme.colors
          .textSecondary,
      textAlign: 'center',
    },
    actions: {
      gap:
        theme.spacing.sm,
      paddingBottom:
        theme.spacing.lg,
    },
    primary: {
      minHeight:
        theme.touch.comfortable,
      borderRadius:
        theme.radius.md,
      backgroundColor:
        theme.colors.primary,
      alignItems: 'center',
      justifyContent:
        'center',
    },
    primaryText: {
      ...theme.typography.button,
      color:
        theme.colors.textInverse,
    },
    secondary: {
      minHeight:
        theme.touch.comfortable,
      borderRadius:
        theme.radius.md,
      borderWidth: 1,
      borderColor:
        theme.colors.primary,
      alignItems: 'center',
      justifyContent:
        'center',
    },
    secondaryText: {
      ...theme.typography.button,
      color:
        theme.colors.primaryDark,
    },
  });
