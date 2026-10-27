import {
  Redirect,
  Tabs,
} from 'expo-router';
import {
  StyleSheet,
  View,
} from 'react-native';

import { useAuth } from '@/context/auth-context';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { ClientGlassTabBar } from '@/features/client/components/ClientGlassTabBar';
import { ClientBookingDraftProvider } from '@/features/client/drafts/ClientBookingDrafts';

export default function ClientLayout() {
  const theme = useCaretakeTheme();
  const { ready, session } =
    useAuth();

  if (!ready) return null;

  if (!session) {
    return (
      <Redirect href="/(auth)/login" />
    );
  }

  if (
    session.user.role !== 'CLIENT'
  ) {
    return (
      <Redirect href="/(caretaker)/caretake" />
    );
  }

  return (
    <ClientBookingDraftProvider>
      <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
        <Tabs
          initialRouteName="home"
          tabBar={props => (
            <ClientGlassTabBar
              {...props}
            />
          )}
          screenOptions={{
            headerShown: false,
            sceneStyle: {
              backgroundColor:
                theme.colors.background,
            },
          }}
        >
          <Tabs.Screen
            name="home"
            options={{
              title: 'Home',
            }}
          />

          <Tabs.Screen
            name="activity"
            options={{
              title: 'Activity',
            }}
          />

          <Tabs.Screen
            name="care"
            options={{
              title: 'Care',
            }}
          />

          <Tabs.Screen
            name="account"
            options={{
              title: 'Account',
            }}
          />
          <Tabs.Screen
            name="profile"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="recipients"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="locations"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="safety"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="accessibility"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="about"
            options={{
              href: null,
            }}
          />
          <Tabs.Screen
            name="booking/[bookingId]"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/baby-care"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/elderly-care"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/special-needs"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/home-care"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/schedule"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="order"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/index"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/workspace"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/new"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/[contractId]"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/[contractId]/manage-schedule"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/[contractId]/payments"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="contracts/[contractId]/sessions/[sessionId]"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/manage-activities"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/schedule-instead"
            options={{
              href: null,
            }}
          />

          <Tabs.Screen
            name="booking/report-problem"
            options={{
              href: null,
            }}
          />
</Tabs>

      </View>
    </ClientBookingDraftProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
