import { Redirect, Tabs } from 'expo-router';

import { CaretakerLocationSync } from '@/components/caretaker-location-sync';
import { useAuth } from '@/context/auth-context';
import { ActiveCareButton } from '@/features/caretaker/components/ActiveCareButton';
import { CaretakerGlassTabBar } from '@/features/caretaker/components/CaretakerGlassTabBar';
import { mobileTheme as theme } from '@/design';

export default function CaretakerLayout() {
  const { ready, session } = useAuth();

  if (!ready) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  if (session.user.role !== 'CARETAKER') return <Redirect href="/(client)/home" />;

  return (
    <CaretakerLocationSync>
      <Tabs
        initialRouteName="caretake"
        tabBar={props => <CaretakerGlassTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Tabs.Screen name="caretake" options={{ title: 'Home' }} />
        <Tabs.Screen name="schedule" options={{ title: 'Schedule' }} />
        <Tabs.Screen name="earnings" options={{ title: 'Earnings' }} />
        <Tabs.Screen name="caretaker-account" options={{ title: 'Account' }} />
        <Tabs.Screen name="active" options={{ href: null }} />
      </Tabs>

      <ActiveCareButton />
    </CaretakerLocationSync>
  );
}
