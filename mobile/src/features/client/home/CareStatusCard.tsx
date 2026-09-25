import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  bookingStatusLabel,
} from '@/features/client/booking/lifecycle';
import type {
  ClientBooking,
} from '@/lib/booking-api';

export function CareStatusCard({
  booking,
  kind,
  onPress,
}: {
  booking: ClientBooking;
  kind: 'active' | 'upcoming';
  onPress: () => void;
}) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const recipient =
    booking.careRecipient
      ?.firstName ??
    'Care recipient';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.card}
    >
      <View
        style={styles.top}
      >
        <Text
          style={[
            styles.kicker,
            kind === 'active' &&
              styles.activeKicker,
          ]}
        >
          {kind === 'active'
            ? 'ACTIVE CARE'
            : 'UPCOMING'}
        </Text>

        <Text
          style={styles.status}
        >
          {bookingStatusLabel(
            booking.status,
          )}
        </Text>
      </View>

      <Text
        style={styles.title}
      >
        {recipient}
      </Text>

      <Text
        style={styles.meta}
      >
        {booking.serviceType
          .replace(/_/g, ' ')
          .toLowerCase()
          .replace(
            /^./,
            value =>
              value.toUpperCase(),
          )}
        {' · '}
        {new Date(
          booking.requestedStartAt,
        ).toLocaleString()}
      </Text>

      {booking.serviceLocation
        ?.addressText ? (
        <Text
          numberOfLines={1}
          style={styles.location}
        >
          {
            booking
              .serviceLocation
              .addressText
          }
        </Text>
      ) : null}
    </Pressable>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
    card: {
      padding: 18,
      borderRadius:
        theme.radius.lg,
      backgroundColor:
        theme.colors.surface,
      borderWidth: 1,
      borderColor:
        theme.colors.border,
      ...theme.shadow.card,
    },

    top: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent:
        'space-between',
      gap: 12,
    },

    kicker: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    activeKicker: {
      color:
        theme.colors.success,
    },

    status: {
      ...theme.typography.caption,
      color:
        theme.colors
          .textSecondary,
    },

    title: {
      ...theme.typography.headline,
      color: theme.colors.text,
      marginTop: 12,
    },

    meta: {
      ...theme.typography.body,
      color:
        theme.colors
          .textSecondary,
      marginTop: 5,
    },

    location: {
      ...theme.typography.caption,
      color:
        theme.colors
          .textTertiary,
      marginTop: 8,
    },
  }); }