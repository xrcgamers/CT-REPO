import { typography as careTypography } from '@/design/typography';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { mobileTheme as theme } from '@/features/mobile/ui/theme';

export default function ForgotPasswordScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.body}>
          Password recovery will be connected to the backend recovery flow in
          the next authentication slice.
        </Text>
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>Back to sign in</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  screen: { flex: 1, justifyContent: 'center', padding: 24 },
  title: {...careTypography.headline, color: theme.colors.text},
  body: {...careTypography.body, marginTop: 12, color: theme.colors.textSecondary},
  back: { marginTop: 28, minHeight: 48, justifyContent: 'center' },
  backText: {...careTypography.body, color: theme.colors.primaryLight},
});
