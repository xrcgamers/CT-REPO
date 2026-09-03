import { StyleSheet, Text, View } from 'react-native';
import { theme } from '@/lib/theme';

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
        <Text style={[styles.letter, { fontSize: size * 0.36 }]}>C</Text>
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
    color: theme.colors.white,
    fontWeight: '800',
    letterSpacing: -1,
  },
});
