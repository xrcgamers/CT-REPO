import { useAuth } from '@/context/auth-context';
import { mobileTheme as theme } from '@/design';
import { AppSymbol } from '@/features/client/ui/AppSymbol';
import {
  listCaretakerAssignments,
  type CaretakerAssignment,
} from '@/lib/caretaker-api';
import { router, useFocusEffect, usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const ACTIVE_SESSION_STATUSES = new Set([
  'UPCOMING',
  'CT_EN_ROUTE',
  'CT_ARRIVED',
  'IN_PROGRESS',
  'COMPLETION_REQUESTED',
  'COMPLETION_CONFIRMED',
]);

function currentAssignment(items: CaretakerAssignment[]) {
  return items.find(
    item =>
      item.status === 'ACTIVE' &&
      item.booking.session &&
      ACTIVE_SESSION_STATUSES.has(item.booking.session.status),
  ) ?? null;
}

/*
 * CARETAKE_ACTIVE_FLOATING_PANEL_V1
 *
 * This global floating control is the only launcher for Active Care.
 * The hidden active route renders as a floating workflow panel and exits
 * automatically when there is no active session.
 */
export function ActiveCareButton() {
  const { session } = useAuth();
  const pathname = usePathname();
  const [assignment, setAssignment] = useState<CaretakerAssignment | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;

  const load = useCallback(async () => {
    if (!session?.accessToken || session.user.role !== 'CARETAKER') return;
    try {
      const response = await listCaretakerAssignments(session.accessToken);
      setAssignment(currentAssignment(response.data));
    } catch {
      // Keep the last known active assignment if a background refresh fails.
    }
  }, [session?.accessToken, session?.user.role]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [load]));

  useEffect(() => {
    if (!assignment) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1600,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1600,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [assignment, pulse]);

  if (!assignment || pathname.includes('/(caretaker)/active')) return null;

  const sessionId = assignment.booking.session?.id;
  if (!sessionId) return null;

  const glowScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.25],
  });
  const glowOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.12, 0.34],
  });

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          { opacity: glowOpacity, transform: [{ scale: glowScale }] },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open active care"
        accessibilityHint="Opens your current care session."
        onPress={() =>
          router.push({
            pathname: '/(caretaker)/active',
            params: { sessionId },
          })
        }
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <AppSymbol name="pulse" size={26} color="#FFFFFF" />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>ACTIVE</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: 20,
    bottom: 94,
    width: 64,
    height: 64,
    zIndex: 200,
  },
  glow: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.violetGlow,
  },
  button: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.94)',
    ...Platform.select({
      web: { boxShadow: '0 8px 22px rgba(93,69,216,0.35)' },
      default: {
        shadowColor: theme.colors.primary,
        shadowOpacity: 0.35,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 9,
      },
    }),
  },
  pressed: { transform: [{ scale: 0.96 }] },
  badge: {
    position: 'absolute',
    right: -10,
    top: -6,
    paddingHorizontal: 6,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.success,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    ...theme.typography.label,
    color: theme.colors.textInverse,
  },
});
