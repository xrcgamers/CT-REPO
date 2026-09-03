import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBookingDraft } from '@/context/booking-draft-context';
import { theme } from '@/lib/theme';

export default function BookingDetailsScreen() {
  const { draft, patchDraft } = useBookingDraft();
  const [hours, setHours] = useState(String(draft.requestedDurationHours));
  const [activities, setActivities] = useState(draft.activityNames.join(', '));
  const [notes, setNotes] = useState(draft.notes);

  const duration = Number(hours);
  const validDuration = Number.isInteger(duration) && duration >= 1 && duration <= 24;
  const validNotes = notes.length <= 2000;
  const parsedActivities = activities.split(',').map((x) => x.trim()).filter(Boolean);
  const validActivities = parsedActivities.length <= 20;
  const valid = validDuration && validNotes && validActivities;

  function next() {
    if (!valid) return;
    patchDraft({
      requestedDurationHours: duration,
      activityNames: parsedActivities,
      notes: notes.trim(),
    });
    router.replace('/(client)/booking-review');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.replace('/(client)/booking-caretaker')} style={styles.back}><Text style={styles.backText}>‹ Back</Text></Pressable>
        <Text style={styles.step}>STEP 4 OF 5</Text>
        <Text style={styles.title}>Session details</Text>
        <Text style={styles.body}>Tell us how long care is needed and anything useful for the Caretaker to know.</Text>

        <Text style={styles.label}>Duration in hours</Text>
        <TextInput value={hours} onChangeText={setHours} keyboardType="number-pad" placeholder="4" placeholderTextColor={theme.colors.muted} style={[styles.input, !validDuration && styles.invalid]} />
        {!validDuration ? <Text style={styles.error}>Enter a whole number from 1 to 24 hours.</Text> : null}

        <Text style={styles.label}>Activities</Text>
        <TextInput value={activities} onChangeText={setActivities} placeholder="e.g. Feeding, mobility support, meal preparation" placeholderTextColor={theme.colors.muted} style={[styles.input, !validActivities && styles.invalid]} />
        <Text style={styles.helper}>Separate activities with commas. Maximum 20.</Text>

        <Text style={styles.label}>Notes</Text>
        <TextInput value={notes} onChangeText={setNotes} multiline maxLength={2000} textAlignVertical="top" placeholder="Anything else Caretake should know?" placeholderTextColor={theme.colors.muted} style={[styles.input, styles.notes, !validNotes && styles.invalid]} />
        <Text style={styles.counter}>{notes.length}/2000</Text>

        <Pressable disabled={!valid} onPress={next} style={[styles.primary, !valid && styles.disabled]}>
          <Text style={styles.primaryText}>Review booking</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.midnight },
  screen: { flexGrow: 1, padding: 22, paddingBottom: 34 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: theme.colors.primaryLight, fontSize: 15, fontWeight: '700' },
  step: { marginTop: 20, color: theme.colors.primaryLight, fontSize: 10, fontWeight: '900', letterSpacing: 1.7 },
  title: { marginTop: 9, color: theme.colors.white, fontSize: 29, fontWeight: '800' },
  body: { marginTop: 8, marginBottom: 25, color: theme.colors.muted, fontSize: 14, lineHeight: 21 },
  label: { marginTop: 16, marginBottom: 8, color: theme.colors.textSecondary, fontSize: 13, fontWeight: '800' },
  input: { minHeight: 54, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.onyx, color: theme.colors.white, fontSize: 15 },
  notes: { minHeight: 130, paddingTop: 14 },
  invalid: { borderColor: theme.colors.error },
  error: { marginTop: 6, color: '#FF9C91', fontSize: 12 },
  helper: { marginTop: 6, color: theme.colors.muted, fontSize: 11 },
  counter: { marginTop: 6, textAlign: 'right', color: theme.colors.muted, fontSize: 11 },
  primary: { marginTop: 28, minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary },
  disabled: { opacity: 0.45 },
  primaryText: { color: theme.colors.midnight, fontSize: 16, fontWeight: '900' },
});
