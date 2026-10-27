// CARETAKE_CLIENT_WORKSPACE_REBUILD_V1
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import {
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

import { useCaretakeTheme } from '@/hooks/use-caretake-theme';

export type CareWorkspaceSnap =
  | 'LOW'
  | 'MID'
  | 'HIGH';

export function CareWorkspaceSheet({
  children,
  style,
  snap = 'MID',
}: {
  children: ReactNode;
  style?: ViewStyle;
  snap?: CareWorkspaceSnap;
}) {
  const theme =
    useCaretakeTheme();
  const styles =
    createStyles(theme);
  const { height: viewportHeight } =
    useWindowDimensions();

  const sheetHeight =
    Math.max(
      440,
      Math.round(
        viewportHeight * 0.78,
      ),
    );

  const offsets =
    useMemo(
      () => ({
        HIGH: 0,
        MID: Math.max(
          120,
          Math.round(
            sheetHeight * 0.25,
          ),
        ),
        LOW: Math.max(
          260,
          Math.round(
            sheetHeight * 0.55,
          ),
        ),
      }),
      [sheetHeight],
    );

  const targetFor =
    (value: CareWorkspaceSnap) =>
      offsets[value];

  const translateY =
    useRef(
      new Animated.Value(
        targetFor(snap),
      ),
    ).current;

  const start =
    useRef(targetFor(snap));

  useEffect(() => {
    const target =
      targetFor(snap);

    start.current = target;

    Animated.spring(
      translateY,
      {
        toValue: target,
        useNativeDriver: true,
        damping: 25,
        stiffness: 220,
        mass: 0.85,
      },
    ).start();
  }, [
    offsets,
    snap,
    translateY,
  ]);

  const nearest =
    (value: number) =>
      (
        [
          offsets.HIGH,
          offsets.MID,
          offsets.LOW,
        ] as number[]
      ).reduce(
        (best, next) =>
          Math.abs(next - value) <
          Math.abs(best - value)
            ? next
            : best,
        offsets.MID,
      );

  const responder =
    useMemo(
      () =>
        PanResponder.create({
          onStartShouldSetPanResponder:
            () => false,
          onMoveShouldSetPanResponder:
            (_, gesture) =>
              Math.abs(gesture.dy) > 5,
          onPanResponderGrant: () => {
            translateY.stopAnimation(
              value => {
                start.current =
                  value;
              },
            );
          },
          onPanResponderMove:
            (_, gesture) => {
              translateY.setValue(
                Math.max(
                  offsets.HIGH,
                  Math.min(
                    offsets.LOW,
                    start.current +
                      gesture.dy,
                  ),
                ),
              );
            },
          onPanResponderRelease:
            (_, gesture) => {
              let target =
                nearest(
                  start.current +
                    gesture.dy,
                );

              if (gesture.vy > 0.8) {
                target =
                  offsets.LOW;
              }

              if (gesture.vy < -0.8) {
                target =
                  offsets.HIGH;
              }

              start.current =
                target;

              Animated.spring(
                translateY,
                {
                  toValue: target,
                  useNativeDriver: true,
                  damping: 25,
                  stiffness: 220,
                  mass: 0.85,
                },
              ).start();
            },
        }),
      [
        offsets,
        translateY,
      ],
    );

  return (
    <Animated.View
      style={[
        styles.sheet,
        style,
        {
          height: sheetHeight,
          transform: [
            { translateY },
          ],
        },
      ]}
    >
      <View
        style={
          styles.handleArea
        }
        {...responder.panHandlers}
      >
        <View
          style={styles.handle}
        />
      </View>

      {children}
    </Animated.View>
  );
}

function createStyles(
  theme: ReturnType<
    typeof useCaretakeTheme
  >,
) {
  return StyleSheet.create({
    sheet: {
      position: 'absolute',
      left: 8,
      right: 8,
      bottom: 8,
      borderRadius:
        theme.radius.xl,
      backgroundColor:
        theme.colors.surface,
      overflow: 'hidden',
      zIndex: 20,
      ...theme.shadow.floating,
    },
    handleArea: {
      minHeight: 30,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor:
        theme.colors.surface,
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
}
