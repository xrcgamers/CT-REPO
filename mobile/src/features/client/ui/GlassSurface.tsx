import type { PropsWithChildren } from 'react';
import { GlassView } from 'expo-glass-effect';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { clientTheme } from './theme';

export function GlassSurface({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  if (Platform.OS === 'ios') {
    return (
      <GlassView
        glassEffectStyle="regular"
        tintColor="rgba(255,255,255,0.65)"
        style={[styles.base, style]}
      >
        {children}
      </GlassView>
    );
  }

  return <View style={[styles.base, styles.fallback, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: clientTheme.radius.xl,
    borderWidth: 1,
    borderColor: clientTheme.colors.glassBorder,
    overflow: 'hidden',
  },
  fallback: {
    backgroundColor: clientTheme.colors.glass,
  },
});
