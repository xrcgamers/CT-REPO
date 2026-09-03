import { Redirect, Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { BookingDraftProvider } from '@/context/booking-draft-context';
import { theme } from '@/lib/theme';

function TabIcon({
  label,
  focused,
  active = false,
}: {
  label: string;
  focused: boolean;
  active?: boolean;
}) {
  if (active) {
    return (
      <View style={[styles.activeCircle, focused && styles.activeCircleFocused]}>
        <Text style={styles.activePlus}>+</Text>
      </View>
    );
  }

  return (
    <Text style={[styles.icon, focused && styles.iconFocused]}>
      {label}
    </Text>
  );
}

export default function ClientLayout() {
  const { ready, session } = useAuth();

  if (!ready) return null;

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (session.user.role !== 'CLIENT') {
    return <Redirect href="/(caretaker)" />;
  }

  return (
    <BookingDraftProvider>
      <Tabs
        initialRouteName="caretake"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.colors.primaryLight,
          tabBarInactiveTintColor: theme.colors.muted,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
          sceneStyle: {
            backgroundColor: theme.colors.midnight,
          },
        }}
      >
        <Tabs.Screen
          name="recent"
          options={{
            title: 'Recent',
            tabBarIcon: ({ focused }) => (
              <TabIcon label="◷" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="caretake"
          options={{
            title: 'CareTake',
            tabBarIcon: ({ focused }) => (
              <TabIcon label="♡" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="active"
          options={{
            title: 'Active',
            tabBarIcon: ({ focused }) => (
              <TabIcon label="+" focused={focused} active />
            ),
          }}
        />

        <Tabs.Screen
          name="contracts"
          options={{
            title: 'Contracts',
            tabBarIcon: ({ focused }) => (
              <TabIcon label="≡" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="account"
          options={{
            title: 'Account',
            tabBarIcon: ({ focused }) => (
              <TabIcon label="○" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen name="index" options={{ href: null }} />
        <Tabs.Screen name="service" options={{ href: null }} />
        <Tabs.Screen name="booking-workspace" options={{ href: null }} />
        <Tabs.Screen name="booking-when" options={{ href: null }} />
        <Tabs.Screen name="booking-recipient" options={{ href: null }} />
        <Tabs.Screen name="booking-recipient-form" options={{ href: null }} />
        <Tabs.Screen name="booking-location" options={{ href: null }} />
        <Tabs.Screen name="add-location" options={{ href: null }} />
        <Tabs.Screen name="booking-caretaker" options={{ href: null }} />
        <Tabs.Screen name="booking-details" options={{ href: null }} />
        <Tabs.Screen name="booking-review" options={{ href: null }} />
        <Tabs.Screen name="booking-success" options={{ href: null }} />
        <Tabs.Screen name="schedule" options={{ href: null }} />
        <Tabs.Screen name="session-details" options={{ href: null }} />
      </Tabs>
    </BookingDraftProvider>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    height: 76,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: theme.colors.onyx,
    borderTopColor: theme.colors.border,
  },

  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
  },

  icon: {
    color: theme.colors.muted,
    fontSize: 22,
    lineHeight: 24,
  },

  iconFocused: {
    color: theme.colors.primaryLight,
  },

  activeCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    marginTop: -16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderWidth: 4,
    borderColor: theme.colors.onyx,
  },

  activeCircleFocused: {
    backgroundColor: theme.colors.primaryLight,
  },

  activePlus: {
    color: theme.colors.midnight,
    fontSize: 28,
    fontWeight: '500',
    marginTop: -2,
  },
});
