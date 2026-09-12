import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import {
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import {
  mobileTheme as theme,
} from '@/design';

export function CareWorkspaceSheet({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle;
}) {
  const translateY =
    useRef(
      new Animated.Value(0),
    ).current;

  const startOffset =
    useRef(0);

  const panResponder =
    useMemo(
      () =>
        PanResponder.create({
          onStartShouldSetPanResponder:
            () => true,

          onMoveShouldSetPanResponder:
            (_, gesture) =>
              Math.abs(
                gesture.dy,
              ) > 5,

          onPanResponderGrant: () => {
            translateY.stopAnimation(
              value => {
                startOffset.current =
                  value;
              },
            );
          },

          onPanResponderMove:
            (_, gesture) => {
              const next = Math.max(
                0,
                Math.min(
                  150,
                  startOffset.current +
                    gesture.dy,
                ),
              );

              translateY.setValue(
                next,
              );
            },

          onPanResponderRelease:
            (_, gesture) => {
              const shouldLower =
                gesture.vy > 0.35 ||
                gesture.dy > 60;

              Animated.spring(
                translateY,
                {
                  toValue:
                    shouldLower
                      ? 120
                      : 0,
                  useNativeDriver:
                    true,
                  damping: 22,
                  stiffness: 220,
                  mass: 0.8,
                },
              ).start();
            },
        }),
      [translateY],
    );

  return (
    <Animated.View
      style={[
        styles.sheet,
        style,
        {
          transform: [
            {
              translateY,
            },
          ],
        },
      ]}
    >
      <View
        style={styles.handleArea}
        {...panResponder.panHandlers}
      >
        <View
          style={styles.handle}
        />
      </View>

      {children}
    </Animated.View>
  );
}

const styles =
  StyleSheet.create({
    sheet: {
      flex: 1,
      borderTopLeftRadius:
        theme.radius.xl,
      borderTopRightRadius:
        theme.radius.xl,
      backgroundColor:
        theme.colors.surface,
      overflow: 'hidden',
      ...theme.shadow.card,
    },

    handleArea: {
      minHeight: 28,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    handle: {
      width: 42,
      height: 5,
      borderRadius:
        theme.radius.pill,
      backgroundColor:
        theme.colors.border,
    },
  });
