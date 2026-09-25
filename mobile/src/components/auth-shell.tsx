import {
  type PropsWithChildren,
} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  CaretakeLogo,
} from '@/components/caretake-logo';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

export const authColors = {
  bg: '#FAF9FF',
  surface: '#FFFFFF',
  text: '#211B35',
  muted: '#746D86',
  violet: '#7657C8',
  violetSoft: '#EEE9FF',
  border: '#E5E0EF',
  error: '#B42318',
  success: '#16794B',
};

export function AuthShell({
  title,
  subtitle,
  children,
}: PropsWithChildren<{
  title: string;
  subtitle: string;
}>) {
  const theme = useCaretakeTheme();
  const colors = { bg: theme.colors.background, surface: theme.colors.surface, text: theme.colors.text, muted: theme.colors.textSecondary, violet: theme.colors.primary, violetSoft: theme.colors.primarySoft, border: theme.colors.border, error: theme.colors.danger, success: theme.colors.success };
  const styles = createStyles(theme, colors);
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={
            styles.content
          }
        >
          <View style={styles.brand}>
            <CaretakeLogo
              size={54}
            />
            <Text
              style={styles.brandText}
            >
              CARETAKE
            </Text>
          </View>

          <Text style={styles.title}>
            {title}
          </Text>

          <Text
            style={styles.subtitle}
          >
            {subtitle}
          </Text>

          <View style={styles.card}>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>, authColors: { bg:string; surface:string; text:string; muted:string; violet:string; violetSoft:string; border:string; error:string; success:string }) { return StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor:
      authColors.bg,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    padding:
      theme.spacing.lg,
    paddingBottom:
      theme.spacing.xxxl,
    justifyContent: 'center',
  },
  brand: {
    alignItems: 'center',
    gap:
      theme.spacing.xs,
    marginBottom:
      theme.spacing.xl,
  },
  brandText: {
    ...theme.typography.status,
    color:
      authColors.violet,
  },
  title: {
    ...theme.typography.pageTitle,
    color: authColors.text,
  },
  subtitle: {
    ...theme.typography.secondary,
    color: authColors.muted,
    marginTop:
      theme.spacing.xs,
    marginBottom:
      theme.spacing.lg,
  },
  card: {
    backgroundColor:
      authColors.surface,
    borderRadius:
      theme.radius.xl,
    borderWidth: 1,
    borderColor:
      authColors.border,
    padding:
      theme.spacing.lg,
    gap:
      theme.spacing.md,
  },
}); }