import { Redirect } from 'expo-router';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '../context/auth-context';
import { theme } from '../lib/theme';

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
      <Redirect href="/(client)/caretake" />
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
    backgroundColor: theme.colors.midnight,
  },

  brand: {
    color: theme.colors.white,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.8,
  },

  tagline: {
    marginTop: 5,
    color: theme.colors.muted,
    fontSize: 14,
  },

  spinner: {
    marginTop: 24,
  },
});