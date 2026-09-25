import { useMemo } from 'react';
import { mobileTheme, type MobileTheme } from '@/design';
import { useAccessibility } from '@/context/accessibility-context';

const darkColors = {
  ...mobileTheme.colors,
  background: '#101116',
  surface: '#181A20',
  surfaceMuted: '#22252D',
  glass: 'rgba(24,26,32,0.88)',
  glassBorder: 'rgba(255,255,255,0.12)',
  text: '#F7F7FA',
  textSecondary: '#C2C5CE',
  textTertiary: '#969BA8',
  textInverse: '#101116',
  primary: '#9B8AFF',
  primaryDark: '#C1B7FF',
  primaryLight: '#B5A8FF',
  primarySoft: '#2B2548',
  success: '#65C993',
  successSoft: '#173326',
  warning: '#F2B55D',
  warningSoft: '#3A2B17',
  danger: '#F07B8C',
  dangerSoft: '#3A1E24',
  info: '#9B8AFF',
  border: '#343741',
  divider: '#343741',
  shadow: '#000000',
} as const;

export function useCaretakeTheme(): MobileTheme {
  const { preferences, textScale, borderWidth } = useAccessibility();

  return useMemo(() => {
    const baseColors = preferences.appearance === 'DARK' ? darkColors : mobileTheme.colors;
    const colors = preferences.contrast === 'STANDARD'
      ? baseColors
      : {
          ...baseColors,
          textSecondary: preferences.appearance === 'DARK' ? '#E0E2E8' : '#4D4E5C',
          border: preferences.appearance === 'DARK' ? '#686D79' : '#B9BAC6',
          divider: preferences.appearance === 'DARK' ? '#686D79' : '#B9BAC6',
        };

    const typography = Object.fromEntries(
      Object.entries(mobileTheme.typography).map(([key, value]) => [
        key,
        {
          ...value,
          fontSize: typeof value.fontSize === 'number' ? value.fontSize * textScale : value.fontSize,
          lineHeight: typeof value.lineHeight === 'number' ? value.lineHeight * textScale : value.lineHeight,
        },
      ]),
    ) as MobileTheme['typography'];

    return {
      ...mobileTheme,
      colors: colors as MobileTheme['colors'],
      typography,
      accessibility: { borderWidth },
    } as MobileTheme & { accessibility: { borderWidth: number } };
  }, [preferences.appearance, preferences.contrast, textScale, borderWidth]);
}
