import { scaledTypography } from '@/design/typography';
import { typography as careTypography } from '@/design/typography';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccessibility, accessibilityHint } from '@/context/accessibility-context';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

type Props = {
  title: string;
  subtitle?: string;
  back?: boolean;
  backTo?: string;
};

export function ScreenHeader({ title, subtitle, back = true, backTo }: Props) {
  const { preferences, textScale, borderWidth } = useAccessibility();
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  function goBack() {
    if (backTo) {
      router.replace(backTo as any);
      return;
    }
    if (typeof router.canGoBack === 'function' && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(client)/home' as any);
  }
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" accessibilityHint={accessibilityHint(preferences.screenReaderHints, 'Return to the previous screen.')} onPress={goBack} style={[styles.back, { borderWidth, borderColor: theme.colors.border }]}>
            <Text style={styles.backText}>{'‹'}</Text>
          </Pressable>
        ) : null}
        <Text accessibilityRole="header" style={[styles.title, scaledTypography('pageTitle', textScale)]}>{title}</Text>
      </View>
      {subtitle ? <Text style={[styles.subtitle, scaledTypography('secondary', textScale)]}>{subtitle}</Text> : null}
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.colors.surface, alignItems: 'center', justifyContent: 'center' },
  backText: { ...careTypography.body, color: theme.colors.text },
  title: { ...careTypography.headline, color: theme.colors.text, flexShrink: 1 },
  subtitle: { ...careTypography.body, color: theme.colors.textSecondary, marginTop: 8 },
}); }
