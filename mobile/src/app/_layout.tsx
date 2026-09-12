import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { RoleRouteGuard } from '@/components/navigation/RoleRouteGuard';
import { AccessibilityProvider } from '@/context/accessibility-context';
import { AuthProvider } from '@/context/auth-context';
import { mobileTheme as theme } from '@/design';
import { configureGlobalTypography } from '@/design/global-typography';

configureGlobalTypography();

export default function RootLayout() {
  return (
    <AuthProvider>
      <AccessibilityProvider>
        <RoleRouteGuard>
          <StatusBar style="dark" />

          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: {
                backgroundColor: theme.colors.background,
              },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(client)" />
            <Stack.Screen name="(caretaker)" />
          </Stack>
        </RoleRouteGuard>
      </AccessibilityProvider>
    </AuthProvider>
  );
}
