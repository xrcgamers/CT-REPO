import {
  colors,
  radius,
  shadow,
  spacing,
  touch,
} from './tokens';
import { typography } from './typography';

export const mobileTheme = {
  colors,
  radius,
  spacing,
  shadow,
  touch,
  typography,
} as const;

export type MobileTheme = typeof mobileTheme;
