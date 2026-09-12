import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useCaretakerLocationStatus } from '@/components/caretaker-location-sync';
import { AppSymbol } from '@/features/client/ui/AppSymbol';
import { mobileTheme as theme } from '@/design';

function relativeTime(date: Date | null) {
  if (!date) return 'Checking your location…';
  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (seconds < 15) return 'Location updated just now';
  if (seconds < 60) return `Location updated ${seconds} seconds ago`;
  const minutes = Math.floor(seconds / 60);
  return `Location updated ${minutes} minute${minutes === 1 ? '' : 's'} ago`;
}

export function LocationReadinessCard() {
  const {
    available,
    availabilityLoading,
    status,
    lastUpdatedAt,
    accuracyMeters,
    message,
    refresh,
  } = useCaretakerLocationStatus();

  const paused = !availabilityLoading && !available;
  const ready = status === 'ready';
  const checking = availabilityLoading || status === 'checking';

  return (
    <View
      style={[
        styles.card,
        !paused && !ready && !checking && styles.attentionCard,
      ]}
    >
      <View style={[
        styles.icon,
        paused
          ? styles.pausedIcon
          : ready
            ? styles.readyIcon
            : checking
              ? styles.checkingIcon
              : styles.attentionIcon,
      ]}>
        <AppSymbol
          name="location"
          size={21}
          color={
            paused
              ? theme.colors.textSecondary
              : ready
                ? theme.colors.success
                : checking
                  ? theme.colors.primary
                  : theme.colors.warning
          }
        />
      </View>

      <View style={styles.copy}>
        <Text style={styles.title}>
          {paused
            ? 'Location sharing paused'
            : ready
              ? 'Ready for nearby requests'
              : checking
                ? 'Checking your location'
                : 'Location needs attention'}
        </Text>
        <Text style={styles.body}>
          {paused
            ? 'Your live location will update when you become available for new care requests. Active Care navigation is unaffected.'
            : ready
              ? relativeTime(lastUpdatedAt)
              : message}
        </Text>
        {ready && accuracyMeters !== null ? (
          <Text style={styles.meta}>
            GPS accuracy about {Math.round(accuracyMeters)} m
          </Text>
        ) : null}
      </View>

      {!paused && !ready && !checking ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void refresh()}
          style={({ pressed }) => [styles.fix, pressed && { opacity: 0.72 }]}
        >
          <Text style={styles.fixText}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 14,
    padding: 15,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  attentionCard: {
    backgroundColor: theme.colors.warningSoft,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pausedIcon: {
    backgroundColor: theme.colors.background,
  },
  readyIcon: { backgroundColor: theme.colors.successSoft },
  checkingIcon: { backgroundColor: theme.colors.primarySoft },
  attentionIcon: { backgroundColor: '#FFFFFF' },
  copy: { flex: 1 },
  title: {
    ...theme.typography.bodyMedium,
    color: theme.colors.text,
  },
  body: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.textTertiary,
    marginTop: 3,
  },
  fix: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.colors.primary,
  },
  fixText: {
    ...theme.typography.label,
    color: theme.colors.textInverse,
  },
});
