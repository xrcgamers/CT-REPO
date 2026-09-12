import { typography as careTypography } from '@/design/typography';
import { StyleSheet, Text, View } from 'react-native';
import { mobileTheme as theme } from '@/features/mobile/ui/theme';

type Props = {
  size?: number;
};

export function BrandMark({ size = 86 }: Props) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="Caretake"
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <View
        style={[
          styles.inner,
          {
            width: size * 0.72,
            height: size * 0.72,
            borderRadius: size * 0.36,
          },
        ]}
      >
        <Text style={styles.letter}>C</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },
  inner: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  letter: {
    ...careTypography.pageTitle,
    color: theme.colors.text,
  },
});
