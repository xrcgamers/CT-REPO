import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/lib/theme';

export default function ScheduleScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <Pressable onPress={() => router.replace('/(client)/caretake')} style={styles.back}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>Schedule Session</Text>
        <Text style={styles.body}>
          Scheduled care will use the same booking engine with a future date and time.
          We will connect this in the booking slice.
        </Text>
      </View>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.midnight },
  screen: { flex: 1, padding: 22 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: theme.colors.primaryLight, fontSize: 15, fontWeight: '700' },
  title: { marginTop: 24, color: theme.colors.white, fontSize: 30, fontWeight: '800' },
  body: { marginTop: 12, color: theme.colors.muted, fontSize: 15, lineHeight: 23 },
});
