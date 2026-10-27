// CARETAKE_CARETAKER_NAV_RESTORE_HOME_V1
// CARETAKE_CARETAKER_TAB_NAV_FIX_V2
import { GlassView } from 'expo-glass-effect';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppSymbol, type AppSymbolName } from '@/features/client/ui/AppSymbol';
import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

const ITEMS: Array<{
  name:
    | 'index'
    | 'schedule'
    | 'caretake'
    | 'caretaker-account';
  label: string;
  icon: AppSymbolName;
}> = [
  {
    name: 'index',
    label: 'Home',
    icon: 'home',
  },
  {
    name: 'schedule',
    label: 'Activity',
    icon: 'recent',
  },
  {
    name: 'caretake',
    label: 'Care',
    icon: 'care',
  },
  {
    name: 'caretaker-account',
    label: 'Account',
    icon: 'person',
  },
];

export function CaretakerGlassTabBar({ state, navigation }: any) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const current = String(state.routes[state.index]?.name ?? '');

  // Active care is a focused workflow. The floating Active Care control
  // is also hidden there, leaving the session screen distraction-free.
  if (current === 'active') return null;

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      <GlassView
        glassEffectStyle="regular"
        tintColor={theme.colors.glass}
        style={styles.bar}
      >
        {ITEMS.map((item) => {
          const index =
            state.routes.findIndex(
              (route: any) =>
                route.name === item.name,
            );

          if (index < 0) {
            return null;
          }

          const route =
            state.routes[index];

          const focused =
            state.index === index;

          return (
            <Pressable
              key={item.name}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{
                selected: focused,
              }}
              onPress={() => {
                const event =
                  navigation.emit({
                    type: 'tabPress',
                    target:
                      route.key,
                    canPreventDefault:
                      true,
                  });

                if (
                  !focused &&
                  !event.defaultPrevented
                ) {
                  navigation.navigate(
                    route.name,
                  );
                }
              }}
              onLongPress={() =>
                navigation.emit({
                  type: 'tabLongPress',
                  target:
                    route.key,
                })
              }
              style={[
                styles.item,
                item.name === 'caretake' &&
                  styles.careItem,
                focused &&
                  styles.itemActive,
                item.name === 'caretake' &&
                  focused &&
                  styles.careItemActive,
              ]}
            >
              <AppSymbol
                name={item.icon}
                size={
                  item.name ===
                  'caretake'
                    ? 24
                    : 21
                }
                color={
                  focused
                    ? theme.colors.primary
                    : theme.colors.textSecondary
                }
              />

              <Text
                style={[
                  styles.label,
                  focused &&
                    styles.labelActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </GlassView>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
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
    borderColor: theme.colors.glassBorder,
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
  careItem: {
    minHeight: 56,
    transform: [{ translateY: -4 }],
    backgroundColor: theme.colors.primarySoft,
  },
  careItemActive: {
    backgroundColor: theme.colors.primarySoft,
  },
  itemActive: { backgroundColor: theme.colors.primarySoft },
  label: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
  labelActive: {
    color: theme.colors.primary,
  },
}); }