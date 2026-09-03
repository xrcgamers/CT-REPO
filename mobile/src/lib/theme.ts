export const theme = {
  colors: {
    midnight: '#010310',
    onyx: '#07191E',
    card: '#0D1F26',

    primary: '#23A9BD',
    primaryLight: '#4BC4D6',
    primaryDark: '#1A8A9C',

    // Compatibility alias used by existing components.
    primarySoft: '#4BC4D6',

    white: '#FFFFFF',
    textSecondary: '#E8ECF1',
    muted: '#9BA3B4',

    // Keep both because existing screens use both names.
    border: '#4A5266',
    divider: '#2A3344',

    success: '#2ECC71',
    warning: '#F1C40F',
    error: '#E74C3C',
    info: '#3498DB',
  },

  radius: {
    sm: 12,
    md: 18,
    lg: 28,
    pill: 999,
  },

  spacing: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 44,
  },
} as const;