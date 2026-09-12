/**
 * Compatibility export for legacy screens.
 *
 * New code must import from '@/design'.
 * Existing screens may continue importing this path while they are
 * incrementally cleaned up; both resolve to the exact same theme object.
 */
export {
  mobileTheme,
  type MobileTheme,
} from '@/design';
