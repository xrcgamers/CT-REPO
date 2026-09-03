import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/lib/theme';

export default function ContractsScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.screen}>
        <Text style={styles.title}>Contracts</Text>
        <View style={styles.empty}>
          <Text style={styles.emptyMark}>▤</Text>
          <Text style={styles.emptyTitle}>No care contracts yet</Text>
          <Text style={styles.emptyBody}>
            Your ongoing and previous care service contracts will appear here.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.midnight },
  screen: { flex: 1, padding: 20 },
  title: { color: theme.colors.white, fontSize: 28, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
  emptyMark: { color: theme.colors.primaryLight, fontSize: 34 },
  emptyTitle: { marginTop: 16, color: theme.colors.white, fontSize: 18, fontWeight: '800' },
  emptyBody: { marginTop: 8, maxWidth: 300, color: theme.colors.muted, textAlign: 'center', lineHeight: 21 },
});
