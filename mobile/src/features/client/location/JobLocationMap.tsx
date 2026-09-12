import {
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  mobileTheme as theme,
} from '@/design';

import type {
  JobLocationMapProps,
} from './JobLocationMap.types';

export function JobLocationMap(
  _props: JobLocationMapProps,
) {
  return (
    <View style={styles.fallback}>
      <Text style={styles.text}>
        The job-location map is available
        on iOS, Android and web.
      </Text>
    </View>
  );
}

const styles =
  StyleSheet.create({
    fallback: {
      minHeight: 220,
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
