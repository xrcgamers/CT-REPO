import { typography as careTypography } from '@/design/typography';
import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        type === 'link' && styles.link,
        type === 'linkPrimary' && styles.linkPrimary,
        type === 'code' && styles.code,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    ...careTypography.caption,
  },
  smallBold: {
    ...careTypography.caption,
  },
  default: {
    ...careTypography.body,
  },
  title: {
    ...careTypography.headline,
  },
  subtitle: {
    ...careTypography.headline,
  },
  link: {
    ...careTypography.button,
  },
  linkPrimary: {
    ...careTypography.button,
    color: '#3c87f7',
  },
  code: {
    ...careTypography.label,
  },
});
