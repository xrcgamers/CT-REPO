import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { useCaretakerLocationStatus } from '@/components/caretaker-location-sync';
import { mobileTheme as theme } from '@/design';

export function AvailabilityCard() {
  const {
    available,
    availabilityLoading,
    availabilityError,
    setAvailable,
  } = useCaretakerLocationStatus();

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.eyebrow}>
            AVAILABILITY
          </Text>

          <Text style={styles.title}>
            {available
              ? 'Available for care requests'
              : 'Unavailable for new requests'}
          </Text>

          <Text style={styles.body}>
            {available
              ? 'CareTake can offer nearby care requests to you.'
              : 'You will not receive new care requests. Any current Active Care session continues normally.'}
          </Text>
        </View>

        {availabilityLoading ? (
          <ActivityIndicator
            color={theme.colors.primary}
          />
        ) : (
          <Switch
            value={available}
            onValueChange={(value) =>
              void setAvailable(value)
            }
            disabled={availabilityLoading}
            trackColor={{
              false: theme.colors.border,
              true: theme.colors.primarySoft,
            }}
            thumbColor={
              available
                ? theme.colors.primary
                : theme.colors.textTertiary
            }
          />
        )}
      </View>

      {availabilityError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {availabilityError}
          </Text>

          <Pressable
            onPress={() =>
              void setAvailable(available)
            }
          >
            <Text style={styles.retry}>
              Try again
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 16,
    padding: 18,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    shadowColor: theme.colors.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: {
      width: 0,
      height: 8,
    },
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  copy: {
    flex: 1,
  },
  eyebrow: {
    ...theme.typography.label,
    color: theme.colors.primary,
  },
  title: {
    ...theme.typography.headline,
    marginTop: 6,
    color: theme.colors.text,
  },
  body: {
    ...theme.typography.body,
    marginTop: 6,
    color: theme.colors.textSecondary,
  },
  errorBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: theme.colors.dangerSoft,
  },
  errorText: {
    ...theme.typography.caption,
    color: theme.colors.danger,
  },
  retry: {
    ...theme.typography.button,
    marginTop: 7,
    color: theme.colors.primary,
  },
});
