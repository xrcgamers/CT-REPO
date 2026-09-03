import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';

import { theme } from '@/lib/theme';

type Props = {
  value?: string;
  onChange(value: string): void;
};

function toLocalInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function initialDate(value?: string) {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }

  const date = new Date();
  date.setMinutes(date.getMinutes() + 30);
  date.setSeconds(0, 0);
  return date;
}

export function BookingDateTimePicker({ value, onChange }: Props) {
  const [selected, setSelected] = useState(() => initialDate(value));

  if (Platform.OS === 'web') {
    const React = require('react');

    return (
      <View style={styles.webWrap}>
        {React.createElement('input', {
          type: 'datetime-local',
          value: toLocalInputValue(selected),
          min: toLocalInputValue(new Date()),
          onChange: (event: any) => {
            const next = new Date(event.target.value);
            if (Number.isNaN(next.getTime())) return;
            setSelected(next);
            onChange(next.toISOString());
          },
          style: {
            width: '100%',
            minHeight: 54,
            borderRadius: 14,
            border: `1px solid ${theme.colors.border}`,
            background: theme.colors.onyx,
            color: theme.colors.white,
            padding: '0 14px',
            fontSize: 15,
            outline: 'none',
            colorScheme: 'dark',
          },
        })}
      </View>
    );
  }

  const DateTimePicker =
    require('@react-native-community/datetimepicker').default;

  const updateDatePart = (_event: unknown, date?: Date) => {
    if (!date) return;
    const next = new Date(selected);
    next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    setSelected(next);
    onChange(next.toISOString());
  };

  const updateTimePart = (_event: unknown, date?: Date) => {
    if (!date) return;
    const next = new Date(selected);
    next.setHours(date.getHours(), date.getMinutes(), 0, 0);
    setSelected(next);
    onChange(next.toISOString());
  };

  return (
    <View style={styles.nativeWrap}>
      <View style={styles.pickerBlock}>
        <Text style={styles.label}>Date</Text>
        <DateTimePicker
          value={selected}
          mode="date"
          minimumDate={new Date()}
          onChange={updateDatePart}
        />
      </View>

      <View style={styles.pickerBlock}>
        <Text style={styles.label}>Time</Text>
        <DateTimePicker
          value={selected}
          mode="time"
          onChange={updateTimePart}
        />
      </View>

      <Pressable
        onPress={() => onChange(selected.toISOString())}
        style={styles.confirm}
      >
        <Text style={styles.confirmText}>Use this date and time</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  webWrap: {
    marginTop: 14,
  },
  nativeWrap: {
    marginTop: 14,
    gap: 14,
  },
  pickerBlock: {
    borderRadius: 16,
    padding: 14,
    backgroundColor: theme.colors.onyx,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  label: {
    marginBottom: 9,
    color: theme.colors.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  confirm: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(35,169,189,0.12)',
    borderWidth: 1,
    borderColor: theme.colors.primaryDark,
  },
  confirmText: {
    color: theme.colors.primaryLight,
    fontSize: 14,
    fontWeight: '800',
  },
});
