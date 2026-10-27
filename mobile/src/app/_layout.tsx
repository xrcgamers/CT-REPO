import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { RoleRouteGuard } from '@/components/navigation/RoleRouteGuard';
import {
  AccessibilityProvider,
  useAccessibility,
} from '@/context/accessibility-context';
import { AuthProvider } from '@/context/auth-context';
import { configureGlobalTypography } from '@/design/global-typography';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

configureGlobalTypography();

function AppNavigation() {
  const theme = useCaretakeTheme();
  const { preferences } = useAccessibility();

  return (
    <RoleRouteGuard>
      <StatusBar
        style={
          preferences.appearance === 'DARK'
            ? 'light'
            : 'dark'
        }
      />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor:
              theme.colors.background,
          },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(client)" />
        <Stack.Screen name="(caretaker)" />
        <Stack.Screen
          name="notifications"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: {
              backgroundColor: 'transparent',
            },
          }}
        />
      </Stack>
    </RoleRouteGuard>
  );
}

export default function RootLayout() {
  return (
    <AccessibilityProvider>
      <AuthProvider>
        <AppNavigation />
      </AuthProvider>
    </AccessibilityProvider>
  );
}
