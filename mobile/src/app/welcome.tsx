import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CaretakeLogo } from '@/components/caretake-logo';
import { theme } from '@/lib/theme';
import { Redirect } from 'expo-router';

import { useAuth } from '../context/auth-context';

const message = 'Care begins with trust. Connection makes it better.';

export default function WelcomeScreen() {
  const [typed, setTyped] = useState('');
  const [showCursor, setShowCursor] = useState(true);
  const contentOpacity = useSharedValue(0);
  const contentY = useSharedValue(18);
  const actionsOpacity = useSharedValue(0);
  const glowX = useSharedValue(0);

  useEffect(() => {
    let typing: ReturnType<typeof setInterval> | undefined;
    let cursor: ReturnType<typeof setInterval> | undefined;

    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced) {
        contentOpacity.value = 1;
        contentY.value = 0;
        actionsOpacity.value = 1;
        setTyped(message);
        setShowCursor(false);
        return;
      }

      contentOpacity.value = withTiming(1, { duration: 600 });
      contentY.value = withTiming(0, { duration: 650, easing: Easing.out(Easing.cubic) });
      actionsOpacity.value = withDelay(900, withTiming(1, { duration: 650 }));
      glowX.value = withRepeat(
        withSequence(withTiming(1, { duration: 4200 }), withTiming(0, { duration: 4200 })),
        -1,
        true,
      );

      let i = 0;
      const startTimer = setTimeout(() => {
        typing = setInterval(() => {
          i += 1;
          setTyped(message.slice(0, i));
          if (i >= message.length && typing) {
            clearInterval(typing);
            setTimeout(() => setShowCursor(false), 900);
          }
        }, 38);
      }, 550);

      cursor = setInterval(() => setShowCursor((v) => !v), 470);

      return () => clearTimeout(startTimer);
    });

    return () => {
      if (typing) clearInterval(typing);
      if (cursor) clearInterval(cursor);
    };
  }, [actionsOpacity, contentOpacity, contentY, glowX]);

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentY.value }],
  }));
  const actionsStyle = useAnimatedStyle(() => ({ opacity: actionsOpacity.value }));
  const glowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -35 + glowX.value * 70 }, { scale: 1 + glowX.value * 0.12 }],
  }));

  const {
  ready,
  session,
} = useAuth();

if (!ready) {
  return null;
}

if (session?.user.role === 'CLIENT') {
  return (
    <Redirect href="/(client)/caretake" />
  );
}

if (session?.user.role === 'CARETAKER') {
  return (
    <Redirect href="/(caretaker)/caretake" />
  );
}

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <Animated.View style={[styles.ambientGlow, glowStyle]} />

        <Animated.View style={[styles.main, contentStyle]}>
          <CaretakeLogo size={78} />

          <Text style={styles.eyebrow}>WELCOME</Text>

          <View style={styles.messageBox}>
            <Text style={styles.message}>
              {typed}
              {showCursor && <Text style={styles.cursor}>|</Text>}
            </Text>
          </View>
        </Animated.View>

        <Animated.View style={[styles.actions, actionsStyle]}>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}
            onPress={() => router.push('/guest')}
          >
            <Text style={styles.outlineText}>Continue as Guest</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            onPress={() => router.push('/(auth)/register')}
          >
            <Text style={styles.primaryText}>Create an account</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            style={styles.signIn}
            onPress={() => router.push('/(auth)/login')}
          >
            <Text style={styles.signInMuted}>
              Already with Caretake? <Text style={styles.signInBlue}>Sign in</Text>
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.midnight },
  screen: { flex: 1, backgroundColor: theme.colors.midnight, paddingHorizontal: 24, overflow: 'hidden' },
  ambientGlow: {
    position: 'absolute',
    width: 330,
    height: 330,
    borderRadius: 165,
    top: '17%',
    left: '10%',
    backgroundColor: theme.colors.primary,
    opacity: 0.075,
  },
  main: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
  eyebrow: {
    marginTop: 28,
    color: theme.colors.primaryLight,
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: 4,
  },
  messageBox: { minHeight: 92, maxWidth: 440, justifyContent: 'center', marginTop: 24 },
  message: {
    color: theme.colors.white,
    textAlign: 'center',
    fontSize: 20,
    lineHeight: 31,
    fontWeight: '400',
  },
  cursor: { color: theme.colors.primaryLight, fontWeight: '300' },
  actions: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingBottom: 22, gap: 12 },
  outlineButton: {
    minHeight: 56,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { color: theme.colors.primaryLight, fontSize: 16, fontWeight: '700' },
  primaryButton: {
    minHeight: 56,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: theme.colors.midnight, fontSize: 16, fontWeight: '800' },
  signIn: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  signInMuted: { color: theme.colors.muted, fontSize: 14 },
  signInBlue: { color: theme.colors.primaryLight, fontWeight: '700' },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
});
