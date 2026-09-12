import { typography as careTypography } from '@/design/typography';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { mobileTheme as theme } from '@/features/mobile/ui/theme';

type Props = {
  size?: number;
  showWordmark?: boolean;
  showTagline?: boolean;
};

export function CaretakeLogo({
  size = 120,
  showWordmark = false,
  showTagline = false,
}: Props) {
  return (
    <View style={styles.wrap}>
      <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel="Caretake logo">
        <Path
          d="M60 55 C52 47 31 31 31 19 C31 8 39 3 48 3 C55 3 60 9 60 14 C60 9 65 3 72 3 C81 3 89 8 89 19 C89 31 68 47 60 55 Z"
          fill="none"
          stroke={theme.colors.primaryLight}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M15 76 C27 69 35 69 44 75 C51 80 57 83 66 82 C72 81 75 77 71 74 C68 72 62 75 56 74"
          fill="none"
          stroke={theme.colors.primaryLight}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M25 94 C43 98 55 101 68 96 L101 78 C107 75 106 69 101 68 C98 67 94 69 90 71 C91 67 87 64 83 66 L74 71"
          fill="none"
          stroke={theme.colors.primary}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>

      {showWordmark && (
        <Text style={styles.wordmark}>
          <Text style={styles.wordWhite}>Care</Text>
          <Text style={styles.wordBlue}>take</Text>
        </Text>
      )}
      {showTagline && <Text style={styles.tagline}>Care. Connected.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  wordmark: {...careTypography.body, marginTop: 5},
  wordWhite: { color: theme.colors.text },
  wordBlue: { color: theme.colors.primary },
  tagline: {...careTypography.body, marginTop: 3, color: theme.colors.textSecondary},
});
