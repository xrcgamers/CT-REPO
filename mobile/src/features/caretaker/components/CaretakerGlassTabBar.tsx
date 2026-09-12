import { GlassView } from 'expo-glass-effect';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppSymbol, type AppSymbolName } from '@/features/client/ui/AppSymbol';
import { mobileTheme as theme } from '@/design';

const ITEMS: Record<string, { label: string; icon: AppSymbolName }> = {
  caretake: { label: 'Home', icon: 'home' },
  schedule: { label: 'Schedule', icon: 'calendar' },
  earnings: { label: 'Earnings', icon: 'recent' },
  'caretaker-account': { label: 'Account', icon: 'person' },
};

export function CaretakerGlassTabBar({ state, navigation }: any) {
  const current = String(state.routes[state.index]?.name ?? '');

  // Active care is a focused workflow. The floating Active Care control
  // is also hidden there, leaving the session screen distraction-free.
  if (current === 'active') return null;

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      <GlassView
        glassEffectStyle="regular"
        tintColor="rgba(255,255,255,0.58)"
        style={styles.bar}
      >
        {Object.entries(ITEMS).map(([name, item]) => {
          const index = state.routes.findIndex((route: any) => route.name === name);
          if (index < 0) return null;

          const focused = state.index === index;
          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: focused }}
              onPress={() => navigation.navigate(name)}
              style={[styles.item, focused && styles.itemActive]}
            >
              <AppSymbol
                name={item.icon}
                size={21}
                color={focused ? theme.colors.primary : theme.colors.textSecondary}
              />
              <Text style={[styles.label, focused && styles.labelActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </GlassView>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    zIndex: 100,
  },
  bar: {
    height: 66,
    borderRadius: 28,
    paddingHorizontal: 7,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    ...Platform.select({
      web: { boxShadow: '0 12px 24px rgba(64,56,106,0.13)' },
      default: {
        shadowColor: theme.colors.shadow,
        shadowOpacity: 0.13,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
        elevation: 8,
      },
    }),
  },
  item: {
    flex: 1,
    height: 52,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  itemActive: { backgroundColor: 'rgba(93,69,216,0.10)' },
  label: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  labelActive: {
    color: theme.colors.primary,
  },
});
