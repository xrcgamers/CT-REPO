import { Redirect, Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { CaretakerLocationSync } from '@/components/caretaker-location-sync';
import { useAuth } from '@/context/auth-context';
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
      <View
        style={[
          styles.activeCircle,
          focused && styles.activeCircleFocused,
        ]}
      >
        <Text style={styles.activeDot}>•</Text>
      </View>
    );
  }

  return (
    <Text
      style={[
        styles.icon,
        focused && styles.iconFocused,
      ]}
    >
      {label}
    </Text>
  );
}

export default function CaretakerLayout() {
  const { ready, session } = useAuth();

  if (!ready) {
    return null;
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (session.user.role !== 'CARETAKER') {
    return <Redirect href="/(client)" />;
  }

  return (
    <>
      {/*
       * Runs once for the entire Caretaker shell.
       *
       * This reads the CT's actual device location
       * and synchronizes it with the backend.
       *
       * Do not mount this separately inside each tab.
       */}
      <CaretakerLocationSync />

      <Tabs
        initialRouteName="caretake"
        screenOptions={{
          headerShown: false,

          tabBarActiveTintColor:
            theme.colors.primaryLight,

          tabBarInactiveTintColor:
            theme.colors.muted,

          tabBarStyle:
            styles.tabBar,

          tabBarLabelStyle:
            styles.tabLabel,

          sceneStyle: {
            backgroundColor:
              theme.colors.midnight,
          },
        }}
      >
        <Tabs.Screen
          name="caretake"
          options={{
            title: 'CareTake',

            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="⌂"
                focused={focused}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="schedule"
          options={{
            title: 'Schedule',

            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="◷"
                focused={focused}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="active"
          options={{
            title: 'Active',

            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="•"
                focused={focused}
                active
              />
            ),
          }}
        />

        <Tabs.Screen
          name="earnings"
          options={{
            title: 'Earnings',

            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="₵"
                focused={focused}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="account"
          options={{
            title: 'Account',

            tabBarIcon: ({ focused }) => (
              <TabIcon
                label="○"
                focused={focused}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="index"
          options={{
            href: null,
          }}
        />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    height: 76,
    paddingTop: 8,
    paddingBottom: 10,

    backgroundColor:
      theme.colors.onyx,

    borderTopColor:
      theme.colors.border,
  },

  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
  },

  icon: {
    color:
      theme.colors.muted,

    fontSize: 22,
    lineHeight: 24,
  },

  iconFocused: {
    color:
      theme.colors.primaryLight,
  },

  activeCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    marginTop: -16,

    alignItems: 'center',
    justifyContent: 'center',

    backgroundColor:
      theme.colors.primary,

    borderWidth: 4,
    borderColor:
      theme.colors.onyx,
  },

  activeCircleFocused: {
    backgroundColor:
      theme.colors.primaryLight,
  },

  activeDot: {
    color:
      theme.colors.midnight,

    fontSize: 30,
    lineHeight: 31,
    fontWeight: '900',
  },
});