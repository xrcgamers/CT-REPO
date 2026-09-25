import { Stack } from 'expo-router';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

export default function AuthLayout() {
  const theme = useCaretakeTheme();
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: theme.colors.background } }} />;
}
