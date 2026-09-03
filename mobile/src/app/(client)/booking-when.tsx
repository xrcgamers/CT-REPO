import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingDateTimePicker } from '@/components/booking-date-time-picker';
import { useBookingDraft } from '@/context/booking-draft-context';
import { theme } from '@/lib/theme';
import type { BookingMode } from '@/types/booking';

const options: Array<{
  mode: BookingMode;
  title: string;
  body: string;
}> = [
  {
    mode: 'NOW',
    title: 'Now',
    body: 'Start the booking process immediately.',
  },
  {
    mode: 'SOON',
    title: 'Soon',
    body: 'Choose a specific time later today or shortly ahead.',
  },
  {
    mode: 'SCHEDULED',
    title: 'Schedule',
    body: 'Choose a future date and time.',
  },
];

export default function BookingWhenScreen() {
  const { draft, patchDraft } = useBookingDraft();
  const [mode, setMode] = useState<BookingMode | undefined>(
    draft.bookingMode,
  );
  const [startAt, setStartAt] = useState<string | undefined>(
    draft.requestedStartAt,
  );
  const [error, setError] = useState<string | null>(null);

  function selectMode(next: BookingMode) {
    setError(null);
    setMode(next);

    if (next === 'NOW') {
      setStartAt(undefined);
    }
  }

  function continueBooking() {
    if (!mode) {
      setError('Choose when you need care.');
      return;
    }

    if (mode !== 'NOW') {
      if (!startAt) {
        setError('Choose a start date and time.');
        return;
      }

      const parsed = new Date(startAt);
      if (
        Number.isNaN(parsed.getTime()) ||
        parsed.getTime() <= Date.now()
      ) {
        setError('The start date and time must be in the future.');
        return;
      }
    }

    patchDraft({
      bookingMode: mode,
      requestedStartAt: mode === 'NOW' ? undefined : startAt,
    });

    router.replace('/(client)/booking-recipient');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <Pressable
          onPress={() => router.replace('/(client)/service')}
          style={styles.back}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.step}>STEP 1 OF 5</Text>
        <Text style={styles.title}>When do you need care?</Text>
        <Text style={styles.body}>
          Choose the timing that best fits this session.
        </Text>

        <View style={styles.options}>
          {options.map((item) => {
            const selected = mode === item.mode;

            return (
              <Pressable
                key={item.mode}
                onPress={() => selectMode(item.mode)}
                style={({ pressed }) => [
                  styles.card,
                  selected && styles.cardSelected,
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.radio,
                    selected && styles.radioSelected,
                  ]}
                >
                  {selected ? (
                    <View style={styles.radioInner} />
                  ) : null}
                </View>

                <View style={styles.copy}>
                  <Text style={styles.cardTitle}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardBody}>
                    {item.body}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {mode && mode !== 'NOW' ? (
          <View style={styles.dateSection}>
            <Text style={styles.dateTitle}>
              Choose start date & time
            </Text>

            <BookingDateTimePicker
              value={startAt}
              onChange={(value) => {
                setStartAt(value);
                setError(null);
              }}
            />

            {startAt ? (
              <Text style={styles.selectedTime}>
                Selected:{' '}
                {new Date(startAt).toLocaleString()}
              </Text>
            ) : null}
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={continueBooking}
          style={styles.primary}
        >
          <Text style={styles.primaryText}>Continue</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: theme.colors.midnight,
  },
  screen: {
    flex: 1,
    padding: 22,
  },
  back: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  backText: {
    color: theme.colors.primaryLight,
    fontSize: 15,
    fontWeight: '700',
  },
  step: {
    marginTop: 18,
    color: theme.colors.primaryLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.7,
  },
  title: {
    marginTop: 9,
    color: theme.colors.white,
    fontSize: 29,
    fontWeight: '800',
  },
  body: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 14,
  },
  options: {
    marginTop: 22,
    gap: 10,
  },
  card: {
    minHeight: 82,
    padding: 15,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: 'rgba(35,169,189,0.08)',
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: theme.colors.border,
  },
  radioSelected: {
    borderColor: theme.colors.primaryLight,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.primaryLight,
  },
  copy: {
    flex: 1,
    marginLeft: 13,
  },
  cardTitle: {
    color: theme.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  cardBody: {
    marginTop: 4,
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  dateSection: {
    marginTop: 18,
  },
  dateTitle: {
    color: theme.colors.textSecondary,
    fontSize: 13,
    fontWeight: '800',
  },
  selectedTime: {
    marginTop: 9,
    color: theme.colors.primaryLight,
    fontSize: 12,
    fontWeight: '700',
  },
  errorBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(231,76,60,0.45)',
    backgroundColor: 'rgba(231,76,60,0.08)',
  },
  errorText: {
    color: '#FF9C91',
    fontSize: 12,
  },
  primary: {
    marginTop: 'auto',
    minHeight: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  primaryText: {
    color: theme.colors.midnight,
    fontSize: 16,
    fontWeight: '900',
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
});
