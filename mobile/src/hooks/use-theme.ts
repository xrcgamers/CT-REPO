import { Colors } from '@/constants/theme';
import { useAccessibility } from '@/context/accessibility-context';

export function useTheme() {
  const { preferences } = useAccessibility();
  return Colors[preferences.appearance === 'DARK' ? 'dark' : 'light'];
}
