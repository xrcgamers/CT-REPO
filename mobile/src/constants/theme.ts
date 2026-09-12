import '@/global.css';

import { Platform } from 'react-native';

import { colors, fontFamily, spacing } from '@/design';

export const Colors = {
  light: {
    text: colors.text,
    background: colors.background,
    backgroundElement: colors.surfaceMuted,
    backgroundSelected: colors.primarySoft,
    textSecondary: colors.textSecondary,
  },
  dark: {
    text: '#FFFFFF',
    background: '#111116',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

export type ThemeColor =
  keyof typeof Colors.light &
  keyof typeof Colors.dark;

export const Fonts = {
  sans: fontFamily,
  serif: Platform.select({
    ios: 'New York',
    android: 'serif',
    web: 'Georgia, serif',
    default: 'serif',
  }),
  rounded: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    web: 'system-ui, sans-serif',
    default: undefined,
  }),
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    web: 'ui-monospace, monospace',
    default: 'monospace',
  }),
};

export const Spacing = {
  half: spacing.xxs,
  one: spacing.xxs,
  two: spacing.sm,
  three: spacing.md,
  four: spacing.lg,
  five: spacing.xl,
  six: 64,
} as const;

export const BottomTabInset =
  Platform.select({
    ios: 50,
    android: 80,
  }) ?? 0;

export const MaxContentWidth = 800;
