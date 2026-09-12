import { Platform } from 'react-native';

export const colors = {
  background: '#F7F8FC',
  surface: '#FFFFFF',
  surfaceMuted: '#F2F3F8',
  glass: 'rgba(255,255,255,0.82)',
  glassBorder: 'rgba(255,255,255,0.92)',

  text: '#151521',
  textSecondary: '#696A7C',
  textTertiary: '#9A9BAA',
  textInverse: '#FFFFFF',

  primary: '#5D45D8',
  primaryDark: '#4932BC',
  primaryLight: '#8B73FF',
  primarySoft: '#EEEAFE',
  violetGlow: '#8B73FF',

  success: '#2E9C62',
  successSoft: '#EAF8F0',
  warning: '#E89B36',
  warningSoft: '#FFF5E7',
  danger: '#D95568',
  dangerSoft: '#FDECEF',
  info: '#5D45D8',

  border: '#ECECF3',
  divider: '#ECECF3',
  shadow: '#40386A',
} as const;

export const spacing = {
  xxs: 4,
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 36,
  xxxl: 48,
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const touch = {
  minimum: 44,
  comfortable: 52,
} as const;

export const fontFamily = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

export const fontFamilyMedium = Platform.select({
  ios: 'System',
  android: 'sans-serif-medium',
  web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  default: undefined,
});

export const shadow = {
  card: Platform.select({
    web: {
      boxShadow: '0 8px 24px rgba(64,56,106,0.08)',
    },
    default: {
      shadowColor: colors.shadow,
      shadowOpacity: 0.08,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 8 },
      elevation: 3,
    },
  }),
  floating: Platform.select({
    web: {
      boxShadow: '0 12px 28px rgba(64,56,106,0.14)',
    },
    default: {
      shadowColor: colors.shadow,
      shadowOpacity: 0.14,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      elevation: 8,
    },
  }),
} as const;
