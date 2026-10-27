// CARETAKE_CARETAKER_NAV_RESTORE_HOME_V1
// CARETAKE_CARETAKER_TAB_NAV_FIX_V2
// CARETAKE_NAV_PRICING_TEXTNODE_FIX_V1
import { Redirect, Tabs } from 'expo-router';

import { CaretakerLocationSync } from '@/components/caretaker-location-sync';
import { useAuth } from '@/context/auth-context';
import { ActiveCareButton } from '@/features/caretaker/components/ActiveCareButton';
import { CaretakerGlassTabBar } from '@/features/caretaker/components/CaretakerGlassTabBar';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

export default function CaretakerLayout() {
  const theme = useCaretakeTheme();
  const { ready, session } = useAuth();

  if (!ready) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  if (session.user.role !== 'CARETAKER') return <Redirect href="/(client)/home" />;

  return (
    <CaretakerLocationSync>
      <Tabs
        initialRouteName="index"
        tabBar={props => <CaretakerGlassTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: 'Home' }}
        />
        <Tabs.Screen
          name="schedule"
          options={{ title: 'Activity' }}
        />
        <Tabs.Screen
          name="caretake"
          options={{ title: 'Care' }}
        />
        <Tabs.Screen
          name="caretaker-account"
          options={{ title: 'Account' }}
        />
        <Tabs.Screen name="earnings" options={{ href: null }} />
        <Tabs.Screen name="active" options={{ href: null }} />
        <Tabs.Screen name="care-contracts/index" options={{ href: null }} />
        <Tabs.Screen name="care-contracts/[contractId]" options={{ href: null }} />
        <Tabs.Screen name="care-contracts/[contractId]/sessions/[sessionId]" options={{ href: null }} />
</Tabs>

      <ActiveCareButton />
    </CaretakerLocationSync>
  );
}
