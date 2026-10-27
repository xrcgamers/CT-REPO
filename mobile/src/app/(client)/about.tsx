import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenHeader } from '@/features/client/components/ScreenHeader';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

const sections = [
  ['Baby Care', 'Support for routine non-medical childcare needs according to the booked scope and caretaker qualifications.'],
  ['Elderly Care', 'Practical day-to-day support for older adults, within the approved Caretake service scope.'],
  ['Special Needs Care', 'Individual support matched to appropriately qualified and approved caretakers.'],
  ['Home Care', 'Non-medical household assistance and practical support.'],
];

export default function AboutScreen() {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenHeader title="About Caretake" subtitle="Understand the services before placing an order."  backTo="/(client)/account" />
      {sections.map(([title, body]) => (
        <View key={title} style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      ))}
      <View style={styles.notice}>
        <Text style={styles.noticeTitle}>Important</Text>
        <Text style={styles.body}>Caretake services should not be presented as emergency or medical services unless the applicable service, caretaker qualification and company policy explicitly allow it. For emergencies, users should contact the appropriate emergency service.</Text>
      </View>
    </ScrollView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    paddingBottom: 80,
  },
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 17,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  title: {
    ...theme.typography.headline,
    color: theme.colors.text,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 7,
  },
  notice: {
    margin: 20,
    padding: 17,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primarySoft,
  },
  noticeTitle: {
    ...theme.typography.headline,
    color: theme.colors.primaryDark,
  },
}); }
