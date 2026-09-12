import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';
import type {
  ApproximateCaretakerMapProps,
} from './ApproximateCaretakerMap.types';

/**
 * TypeScript/general-platform fallback.
 *
 * Metro selects ApproximateCaretakerMap.native.tsx on iOS/Android
 * and ApproximateCaretakerMap.web.tsx on web.
 */
export function ApproximateCaretakerMap(
  _props: ApproximateCaretakerMapProps,
) {
  return (
    <View style={styles.fallback}>
      <Text style={styles.text}>
        Nearby Caretaker map is available
        on the supported app platforms.
      </Text>
    </View>
  );
}

const styles =
  StyleSheet.create({
    fallback: {
      minHeight: 180,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      backgroundColor:
        theme.colors.surfaceMuted,
    },
    text: {
      ...theme.typography.secondary,
      color:
        theme.colors.textSecondary,
      textAlign: 'center',
    },
  });
