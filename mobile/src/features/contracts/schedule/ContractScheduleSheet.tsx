
import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  Modal,
  Pressable,
  ScrollView,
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
  AdvancedCareCalendar,
  type CalendarMarker,
} from '@/components/date/AdvancedCareCalendar';

import {
  useAccessibility,
} from '@/context/accessibility-context';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  formatDateKeyLong,
} from './calendar-utils';

const TIMES =
  Array.from(
    {
      length: 29,
    },
    (
      _,
      index,
    ) => {
      const total =
        6 *
          60 +
        index *
          30;

      const hours =
        Math.floor(
          total /
            60,
        );

      const minutes =
        total %
        60;

      return (
        String(
          hours,
        ).padStart(
          2,
          '0',
        ) +
        ':' +
        String(
          minutes,
        ).padStart(
          2,
          '0',
        )
      );
    },
  );

type Props = {
  visible: boolean;

  mode:
    | 'SINGLE'
    | 'MULTIPLE';

  title?: string;

  initialDate: string;

  initialTime: string;

  minimumDate: string;

  maximumDate: string;

  occupiedDates?: string[];

  originalDate?: string;

  selectedCount?: number;

  busy?: boolean;

  onClose:
    () => void;

  onApply: (
    value: {
      date:
        string;

      time:
        string;
    },
  ) => void;
};

export function ContractScheduleSheet({
  visible,
  mode,
  title =
    'Change schedule',
  initialDate,
  initialTime,
  minimumDate,
  maximumDate,
  occupiedDates = [],
  originalDate,
  selectedCount = 1,
  busy = false,
  onClose,
  onApply,
}: Props) {
  const theme =
    useCaretakeTheme();

  const {
    preferences,
  } =
    useAccessibility();

  const [
    selectedDate,
    setSelectedDate,
  ] =
    useState(
      initialDate,
    );

  const [
    selectedTime,
    setSelectedTime,
  ] =
    useState(
      initialTime,
    );

  const backdrop =
    useSharedValue(
      0,
    );

  const translateY =
    useSharedValue(
      70,
    );

  const motion =
    preferences.reduceMotion
      ? ReduceMotion.Always
      : ReduceMotion.Never;

  useEffect(
    () => {
      if (!visible) {
        return;
      }

      setSelectedDate(
        initialDate,
      );

      setSelectedTime(
        initialTime,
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
      initialDate,
      initialTime,
      motion,
      translateY,
      visible,
    ],
  );

  const blockedDates =
    useMemo(
      () =>
        occupiedDates.filter(
          date =>
            date !==
            originalDate,
        ),
      [
        occupiedDates,
        originalDate,
      ],
    );

  const markers =
    useMemo<
      CalendarMarker[]
    >(
      () =>
        occupiedDates.map(
          date => ({
            date,
            label:
              date ===
              originalDate
                ? 'Current care date'
                : 'Existing care date',
            tone:
              date ===
              originalDate
                ? 'PRIMARY'
                : 'MUTED',
          }),
        ),
      [
        occupiedDates,
        originalDate,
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
    if (busy) {
      return;
    }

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
        70,
        {
          duration:
            170,
          reduceMotion:
            motion,
        },
      );

    setTimeout(
      onClose,
      preferences.reduceMotion
        ? 0
        : 175,
    );
  }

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
          disabled={
            busy
          }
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
                styles.flex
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
                CONTRACT CARE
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
              disabled={
                busy
              }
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

          <ScrollView
            showsVerticalScrollIndicator={
              false
            }
          >
            {mode ===
            'SINGLE' ? (
              <>
                <AdvancedCareCalendar
                  value={
                    selectedDate
                  }
                  minimumDate={
                    minimumDate
                  }
                  maximumDate={
                    maximumDate
                  }
                  blockedDates={
                    blockedDates
                  }
                  markers={
                    markers
                  }
                  onChange={
                    setSelectedDate
                  }
                />

                <View
                  style={[
                    styles.dateSummary,
                    {
                      backgroundColor:
                        theme.colors
                          .primarySoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.summaryLabel,
                      {
                        color:
                          theme.colors
                            .textSecondary,
                      },
                    ]}
                  >
                    New care date
                  </Text>

                  <Text
                    style={[
                      styles.summaryValue,
                      {
                        color:
                          theme.colors
                            .text,
                      },
                    ]}
                  >
                    {formatDateKeyLong(
                      selectedDate,
                    )}
                  </Text>
                </View>
              </>
            ) : (
              <View
                style={[
                  styles.batch,
                  {
                    backgroundColor:
                      theme.colors
                        .primarySoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.batchCount,
                    {
                      color:
                        theme.colors
                          .primary,
                    },
                  ]}
                >
                  {selectedCount}
                </Text>

                <View
                  style={
                    styles.flex
                  }
                >
                  <Text
                    style={[
                      styles.batchTitle,
                      {
                        color:
                          theme.colors
                            .text,
                      },
                    ]}
                  >
                    care sessions selected
                  </Text>

                  <Text
                    style={[
                      styles.batchBody,
                      {
                        color:
                          theme.colors
                            .textSecondary,
                      },
                    ]}
                  >
                    Their dates stay unchanged. The new start time will apply to each selected occurrence.
                  </Text>
                </View>
              </View>
            )}

            <View
              style={
                styles.timeSection
              }
            >
              <Text
                style={[
                  styles.timeTitle,
                  {
                    color:
                      theme.colors
                        .text,
                  },
                ]}
              >
                Start time
              </Text>

              <Text
                style={[
                  styles.timeSubtitle,
                  {
                    color:
                      theme.colors
                        .textSecondary,
                  },
                ]}
              >
                Uganda time
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={
                  false
                }
                contentContainerStyle={
                  styles.timeRow
                }
              >
                {TIMES.map(
                  time => {
                    const selected =
                      time ===
                      selectedTime;

                    return (
                      <Pressable
                        key={
                          time
                        }
                        disabled={
                          busy
                        }
                        onPress={() =>
                          setSelectedTime(
                            time,
                          )
                        }
                        style={({ pressed }) => [
                          styles.timeChip,

                          {
                            borderColor:
                              selected
                                ? theme
                                    .colors
                                    .primary
                                : theme
                                    .colors
                                    .border,

                            backgroundColor:
                              selected
                                ? theme
                                    .colors
                                    .primary
                                : theme
                                    .colors
                                    .surfaceMuted,
                          },

                          pressed &&
                            styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.timeText,
                            {
                              color:
                                selected
                                  ? theme
                                      .colors
                                      .textInverse
                                  : theme
                                      .colors
                                      .text,
                            },
                          ]}
                        >
                          {time}
                        </Text>
                      </Pressable>
                    );
                  },
                )}
              </ScrollView>
            </View>

            <Pressable
              disabled={
                busy
              }
              onPress={() =>
                onApply({
                  date:
                    selectedDate,

                  time:
                    selectedTime,
                })
              }
              style={[
                styles.apply,
                {
                  backgroundColor:
                    theme.colors
                      .primary,
                },

                busy &&
                  styles.disabled,
              ]}
            >
              <Text
                style={[
                  styles.applyText,
                  {
                    color:
                      theme.colors
                        .textInverse,
                  },
                ]}
              >
                {busy
                  ? 'Applyingâ€¦'
                  : mode ===
                      'SINGLE'
                    ? 'Request schedule change'
                    : 'Change ' +
                      selectedCount +
                      ' sessions'}
              </Text>
            </Pressable>
          </ScrollView>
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
      maxHeight:
        '95%',
      borderTopLeftRadius:
        30,
      borderTopRightRadius:
        30,
      borderWidth: 1,
      paddingHorizontal:
        18,
      paddingTop: 10,
      paddingBottom:
        26,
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
        16,
    },

    flex: {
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

    dateSummary: {
      marginTop: 12,
      borderRadius: 16,
      padding: 14,
    },

    summaryLabel: {
      fontSize: 11,
      fontWeight:
        '700',
    },

    summaryValue: {
      marginTop: 3,
      fontSize: 15,
      fontWeight:
        '800',
    },

    batch: {
      borderRadius: 18,
      padding: 16,
      flexDirection:
        'row',
      alignItems:
        'center',
      gap: 14,
    },

    batchCount: {
      fontSize: 34,
      fontWeight:
        '800',
    },

    batchTitle: {
      fontSize: 16,
      fontWeight:
        '800',
    },

    batchBody: {
      marginTop: 4,
      fontSize: 12,
      lineHeight: 18,
    },

    timeSection: {
      marginTop: 18,
    },

    timeTitle: {
      fontSize: 17,
      fontWeight:
        '800',
    },

    timeSubtitle: {
      marginTop: 2,
      fontSize: 12,
    },

    timeRow: {
      gap: 8,
      paddingVertical:
        12,
      paddingRight:
        20,
    },

    timeChip: {
      minWidth: 72,
      minHeight: 44,
      borderRadius: 14,
      borderWidth: 1,
      alignItems:
        'center',
      justifyContent:
        'center',
      paddingHorizontal:
        13,
    },

    timeText: {
      fontSize: 14,
      fontWeight:
        '700',
    },

    apply: {
      minHeight: 54,
      marginTop: 8,
      borderRadius: 17,
      alignItems:
        'center',
      justifyContent:
        'center',
      marginBottom: 10,
    },

    applyText: {
      fontSize: 15,
      fontWeight:
        '800',
    },

    pressed: {
      transform: [
        {
          scale: 0.96,
        },
      ],
    },

    disabled: {
      opacity: 0.5,
    },
  });

