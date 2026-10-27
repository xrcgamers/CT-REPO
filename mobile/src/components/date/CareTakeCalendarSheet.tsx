
import {
  useEffect,
  useState,
} from 'react';

import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  useAccessibility,
} from '@/context/accessibility-context';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  createUgandaInstant,
  kampalaDateKey,
  kampalaTimeKey,
} from '@/features/contracts/schedule/calendar-utils';

import {
  AdvancedCareCalendar,
  type CalendarMarker,
} from './AdvancedCareCalendar';

function defaultMaximumDate() {
  return new Date(
    Date.now() +
      90 *
        24 *
        60 *
        60 *
        1000,
  );
}

export function CareTakeCalendarSheet({
  visible,
  value,
  onClose,
  onChange,
  minimumDate = new Date(),
  maximumDate = undefined,
  markers = [],
  title = 'Choose date',
}: {
  visible: boolean;
  value: Date;
  onClose: () => void;
  onChange: (
    value: Date,
  ) => void;
  minimumDate?: Date;
  maximumDate?: Date | null;
  markers?: CalendarMarker[];
  title?: string;
}) {
  const theme =
    useCaretakeTheme();

  const {
    preferences,
  } =
    useAccessibility();

  const [
    selected,
    setSelected,
  ] =
    useState(
      kampalaDateKey(
        value,
      ),
    );

  const backdrop =
    useSharedValue(
      0,
    );

  const translateY =
    useSharedValue(
      56,
    );

  const reduceMotion =
    preferences.reduceMotion;

  const motion =
    reduceMotion
      ? ReduceMotion.Always
      : ReduceMotion.Never;

  useEffect(
    () => {
      if (!visible) {
        return;
      }

      setSelected(
        kampalaDateKey(
          value,
        ),
      );

      backdrop.value =
        withTiming(
          1,
          {
            duration:
              180,
            reduceMotion:
              motion,
          },
        );

      translateY.value =
        withTiming(
          0,
          {
            duration:
              230,
            easing:
              Easing.out(
                Easing.cubic,
              ),
            reduceMotion:
              motion,
          },
        );
    },
    [
      backdrop,
      motion,
      translateY,
      value,
      visible,
    ],
  );

  const backdropStyle =
    useAnimatedStyle(
      () => ({
        opacity:
          backdrop.value,
      }),
    );

  const sheetStyle =
    useAnimatedStyle(
      () => ({
        transform: [
          {
            translateY:
              translateY.value,
          },
        ],
      }),
    );

  function close() {
    backdrop.value =
      withTiming(
        0,
        {
          duration:
            140,
          reduceMotion:
            motion,
        },
      );

    translateY.value =
      withTiming(
        56,
        {
          duration:
            170,
          reduceMotion:
            motion,
        },
        finished => {
          if (
            finished
          ) {
            /*
             * Modal owner controls visibility.
             */
          }
        },
      );

    setTimeout(
      onClose,
      reduceMotion
        ? 0
        : 175,
    );
  }

  const effectiveMaximum =
    maximumDate === null
      ? undefined
      : maximumDate ??
        defaultMaximumDate();

  return (
    <Modal
      visible={
        visible
      }
      transparent
      animationType="none"
      onRequestClose={
        close
      }
    >
      <View
        style={
          styles.root
        }
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdrop,
            backdropStyle,
          ]}
        />

        <Pressable
          style={
            StyleSheet.absoluteFill
          }
          onPress={
            close
          }
        />

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor:
                theme.colors
                  .surface,

              borderColor:
                theme.colors
                  .border,
            },
            sheetStyle,
          ]}
        >
          <View
            style={[
              styles.handle,
              {
                backgroundColor:
                  theme.colors
                    .border,
              },
            ]}
          />

          <View
            style={
              styles.header
            }
          >
            <View
              style={
                styles.headerCopy
              }
            >
              <Text
                style={[
                  styles.eyebrow,
                  {
                    color:
                      theme.colors
                        .primary,
                  },
                ]}
              >
                CARETAKE CALENDAR
              </Text>

              <Text
                style={[
                  styles.title,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                {title}
              </Text>
            </View>

            <Pressable
              onPress={
                close
              }
              style={[
                styles.close,
                {
                  backgroundColor:
                    theme.colors
                      .surfaceMuted,
                },
              ]}
            >
              <Text
                style={[
                  styles.closeText,
                  {
                    color:
                      theme.colors
                        .textSecondary,
                  },
                ]}
              >
                Ã—
              </Text>
            </Pressable>
          </View>

          <AdvancedCareCalendar
            value={
              selected
            }
            minimumDate={
              kampalaDateKey(
                minimumDate,
              )
            }
            maximumDate={
              effectiveMaximum
                ? kampalaDateKey(
                    effectiveMaximum,
                  )
                : undefined
            }
            markers={
              markers
            }
            onChange={
              key => {
                setSelected(
                  key,
                );

                const next =
                  createUgandaInstant(
                    key,
                    kampalaTimeKey(
                      value,
                    ),
                  );

                onChange(
                  next,
                );
              }
            }
          />

          <Text
            style={[
              styles.hint,
              {
                color:
                  theme.colors
                    .textSecondary,
              },
            ]}
          >
            Swipe the calendar left or right to move between months.
          </Text>

          <Pressable
            onPress={
              close
            }
            style={[
              styles.done,
              {
                backgroundColor:
                  theme.colors
                    .primary,
              },
            ]}
          >
            <Text
              style={[
                styles.doneText,
                {
                  color:
                    theme.colors
                      .textInverse,
                },
              ]}
            >
              Use this date
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles =
  StyleSheet.create({
    root: {
      flex: 1,
      justifyContent:
        'flex-end',
    },

    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor:
        '#000000',
    },

    sheet: {
      paddingHorizontal:
        18,
      paddingTop: 10,
      paddingBottom:
        28,
      borderTopLeftRadius:
        30,
      borderTopRightRadius:
        30,
      borderWidth: 1,
      maxHeight:
        '94%',
    },

    handle: {
      width: 44,
      height: 5,
      borderRadius:
        999,
      alignSelf:
        'center',
      marginBottom:
        17,
    },

    header: {
      flexDirection:
        'row',
      alignItems:
        'center',
      gap: 12,
      marginBottom:
        15,
    },

    headerCopy: {
      flex: 1,
    },

    eyebrow: {
      fontSize: 11,
      fontWeight:
        '800',
      letterSpacing:
        1,
    },

    title: {
      marginTop: 3,
      fontSize: 23,
      fontWeight:
        '800',
    },

    close: {
      width: 42,
      height: 42,
      borderRadius:
        21,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    closeText: {
      fontSize: 26,
      lineHeight: 29,
    },

    hint: {
      marginTop: 10,
      textAlign:
        'center',
      fontSize: 12,
      lineHeight: 17,
    },

    done: {
      minHeight: 52,
      marginTop: 14,
      borderRadius: 17,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    doneText: {
      fontSize: 15,
      fontWeight:
        '800',
    },
  });

