import { typography as careTypography } from '@/design/typography';
import { Redirect } from 'expo-router';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '../context/auth-context';
import { mobileTheme as theme } from '@/design/theme';

export default function IndexScreen() {
  const {
    ready,
    session,
  } = useAuth();

  if (!ready) {
    return (
      <View style={styles.loading}>
        <Text style={styles.brand}>
          CareTake
        </Text>

        <Text style={styles.tagline}>
          Care. Connected.
        </Text>

        <ActivityIndicator
          size="small"
          color={theme.colors.primary}
          style={styles.spinner}
        />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/welcome" />;
  }

  if (session.user.role === 'CLIENT') {
    return (
      <Redirect href="/(client)/home" />
    );
  }

  if (session.user.role === 'CARETAKER') {
    return (
      <Redirect href="/(caretaker)/caretake" />
    );
  }

  return <Redirect href="/welcome" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },

  brand: {
    ...careTypography.body,
    color: theme.colors.text,
  },

  tagline: {
    ...careTypography.body,
    marginTop: 5,
    color: theme.colors.textSecondary,
  },

  spinner: {
    marginTop: 24,
  },
});