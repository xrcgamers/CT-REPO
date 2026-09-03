import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBookingDraft } from '@/context/booking-draft-context';
import { theme } from '@/lib/theme';
import type { ServiceType } from '@/types/booking';

const serviceMap: Record<string, ServiceType> = {
  'Baby Care': 'BABY_CARE',
  'Elderly Care': 'ELDERLY_CARE',
  'Special Needs Care': 'SPECIAL_NEEDS_CARE',
  'Home Care': 'HOME_CARE',
};

export default function ServiceScreen() {
  const params = useLocalSearchParams<{
    service?: string;
    bookingSessionId?: string;
  }>();
  const {
    draft,
    patchDraft,
    startNewDraft,
  } = useBookingDraft();
  const title = params.service || 'Care service';
  const serviceType = serviceMap[title];

  function continueBooking() {
    if (!serviceType) return;

    const belongsToCurrentSession =
      !!params.bookingSessionId &&
      params.bookingSessionId ===
        draft.bookingSessionId;

    if (
      params.bookingSessionId &&
      !belongsToCurrentSession
    ) {
      startNewDraft({ serviceType });
    } else {
      patchDraft({ serviceType });
    }

    router.replace('/(client)/booking-when');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <Pressable onPress={() => router.replace('/(client)/caretake')} style={styles.back}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.eyebrow}>NEW BOOKING</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>
          We’ll guide you through when care is needed, who needs care, where it
          will happen, and the session details.
        </Text>

        <Pressable
          disabled={!serviceType}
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
  safe: { flex: 1, backgroundColor: theme.colors.midnight },
  screen: { flex: 1, padding: 22 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: theme.colors.primaryLight, fontSize: 15, fontWeight: '700' },
  eyebrow: { marginTop: 35, color: theme.colors.primaryLight, fontSize: 11, fontWeight: '900', letterSpacing: 1.8 },
  title: { marginTop: 10, color: theme.colors.white, fontSize: 32, fontWeight: '800' },
  body: { marginTop: 12, color: theme.colors.muted, fontSize: 15, lineHeight: 23, maxWidth: 480 },
  primary: { marginTop: 'auto', minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.primary },
  primaryText: { color: theme.colors.midnight, fontSize: 16, fontWeight: '900' },
});
