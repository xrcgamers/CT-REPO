import {
  Animated,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import {
  useEffect,
  useRef,
} from 'react';

export function ContractAmbientBackground({
  compact = false,
}: {
  compact?: boolean;
}) {
  const drift =
    useRef(
      new Animated.Value(0),
    ).current;

  const breathe =
    useRef(
      new Animated.Value(0),
    ).current;

  useEffect(() => {
    const driftLoop =
      Animated.loop(
        Animated.sequence([
          Animated.timing(
            drift,
            {
              toValue: 1,
              duration: 9000,
              easing:
                Easing.inOut(
                  Easing.sin,
                ),
              useNativeDriver:
                true,
            },
          ),
          Animated.timing(
            drift,
            {
              toValue: 0,
              duration: 9000,
              easing:
                Easing.inOut(
                  Easing.sin,
                ),
              useNativeDriver:
                true,
            },
          ),
        ]),
      );

    const breatheLoop =
      Animated.loop(
        Animated.sequence([
          Animated.timing(
            breathe,
            {
              toValue: 1,
              duration: 6500,
              easing:
                Easing.inOut(
                  Easing.quad,
                ),
              useNativeDriver:
                true,
            },
          ),
          Animated.timing(
            breathe,
            {
              toValue: 0,
              duration: 6500,
              easing:
                Easing.inOut(
                  Easing.quad,
                ),
              useNativeDriver:
                true,
            },
          ),
        ]),
      );

    driftLoop.start();
    breatheLoop.start();

    return () => {
      driftLoop.stop();
      breatheLoop.stop();
    };
  }, [
    breathe,
    drift,
  ]);

  const shiftX =
    drift.interpolate({
      inputRange: [0, 1],
      outputRange:
        compact
          ? [-10, 12]
          : [-28, 34],
    });

  const shiftY =
    drift.interpolate({
      inputRange: [0, 1],
      outputRange:
        compact
          ? [6, -8]
          : [18, -24],
    });

  const scale =
    breathe.interpolate({
      inputRange: [0, 1],
      outputRange: [0.96, 1.08],
    });

  const opacity =
    breathe.interpolate({
      inputRange: [0, 1],
      outputRange: [0.28, 0.5],
    });

  return (
    <View
      pointerEvents="none"
      style={
        StyleSheet.absoluteFill
      }
    >
      <Animated.View
        style={[
          styles.orb,
          compact
            ? styles.compactOrbOne
            : styles.orbOne,
          {
            opacity,
            transform: [
              {
                translateX:
                  shiftX,
              },
              {
                translateY:
                  shiftY,
              },
              {
                scale,
              },
            ],
          },
        ]}
      />

      <Animated.View
        style={[
          styles.orb,
          compact
            ? styles.compactOrbTwo
            : styles.orbTwo,
          {
            opacity,
            transform: [
              {
                translateX:
                  Animated.multiply(
                    shiftX,
                    -0.65,
                  ),
              },
              {
                translateY:
                  Animated.multiply(
                    shiftY,
                    -0.45,
                  ),
              },
            ],
          },
        ]}
      />

      {!compact ? (
        <Animated.View
          style={[
            styles.line,
            {
              opacity,
              transform: [
                {
                  translateX:
                    shiftX,
                },
              ],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles =
  StyleSheet.create({
    orb: {
      position:
        'absolute',
      borderRadius: 999,
    },

    orbOne: {
      width: 290,
      height: 290,
      top: -110,
      right: -80,
      backgroundColor:
        'rgba(124,58,237,0.16)',
    },

    orbTwo: {
      width: 240,
      height: 240,
      bottom: 70,
      left: -120,
      backgroundColor:
        'rgba(236,72,153,0.10)',
    },

    compactOrbOne: {
      width: 150,
      height: 150,
      top: -60,
      right: -20,
      backgroundColor:
        'rgba(124,58,237,0.20)',
    },

    compactOrbTwo: {
      width: 100,
      height: 100,
      bottom: -48,
      left: 18,
      backgroundColor:
        'rgba(236,72,153,0.12)',
    },

    line: {
      position:
        'absolute',
      width: 220,
      height: 1,
      top: '42%',
      right: -30,
      backgroundColor:
        'rgba(124,58,237,0.14)',
      transform: [
        {
          rotate:
            '-18deg',
        },
      ],
    },
  });
