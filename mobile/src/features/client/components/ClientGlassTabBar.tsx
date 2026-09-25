import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import { AppSymbol } from '../ui/AppSymbol';

const ITEMS = {
  home: { label: 'Home', icon: 'home' as const },
  activity: { label: 'Activity', icon: 'recent' as const },
  care: { label: 'Care', icon: 'pulse' as const },
  account: { label: 'Account', icon: 'person' as const },
};

export function ClientGlassTabBar({
  state,
  navigation,
}: any) {
  const insets = useSafeAreaInsets();
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const route = state.routes[state.index];
  const current = String(route?.name ?? '');
  const params = route?.params ?? {};

  const isPrimary = Object.prototype.hasOwnProperty.call(
    ITEMS,
    current,
  );

  const isCareWorkspace =
    current === 'care' &&
    Boolean(
      params.serviceType ||
        params.draftId ||
        params.preferredCaretakerId,
    );

  if (!isPrimary || isCareWorkspace) {
    return null;
  }

  return (
    <View
      style={[
        styles.safeArea,
        {
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      <View style={styles.bar}>
        {Object.entries(ITEMS).map(([name, item]) => {
          const index = state.routes.findIndex(
            (candidate: any) => candidate.name === name,
          );

          if (index < 0) return null;

          const focused = state.index === index;
          const care = name === 'care';

          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: focused }}
              onPress={() => navigation.navigate(name)}
              style={styles.item}
            >
              <View
                style={[
                  styles.iconWrap,
                  care && styles.careIconWrap,
                  focused && !care && styles.iconWrapActive,
                ]}
              >
                <AppSymbol
                  name={item.icon}
                  size={care ? 22 : 20}
                  color={
                    care
                      ? theme.colors.textInverse
                      : focused
                        ? theme.colors.primary
                        : theme.colors.textSecondary
                  }
                />
              </View>

              <Text
                style={[
                  styles.label,
                  focused && styles.labelActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  safeArea: {
    backgroundColor: theme.colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },

  bar: {
    minHeight: 64,
    paddingHorizontal: 8,
    paddingTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
  },

  item: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },

  iconWrap: {
    width: 34,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconWrapActive: {
    backgroundColor: theme.colors.primarySoft,
  },

  careIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
  },

  label: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },

  labelActive: {
    ...theme.typography.status,
    color: theme.colors.primary,
  },
}); }