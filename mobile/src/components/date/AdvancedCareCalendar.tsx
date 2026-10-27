
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  PanResponder,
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
  addMonths,
  compareDateKeys,
  dateKeyFromParts,
  daysInMonth,
  formatCalendarMonth,
  formatDateKeyLong,
  kampalaDateKey,
  mondayFirstWeekday,
  parseDateKey,
} from '@/features/contracts/schedule/calendar-utils';

export type CalendarMarkerTone =
  | 'PRIMARY'
  | 'SUCCESS'
  | 'WARNING'
  | 'DANGER'
  | 'MUTED';

export type CalendarMarker = {
  date: string;
  label?: string;
  tone?:
    CalendarMarkerTone;
};

type CalendarTheme =
  ReturnType<
    typeof useCaretakeTheme
  >;

type Props = {
  value?: string | null;

  onChange?: (
    value: string,
  ) => void;

  minimumDate?: string;

  maximumDate?: string;

  blockedDates?: string[];

  markers?: CalendarMarker[];

  themeOverride?: CalendarTheme;

  reduceMotionOverride?: boolean;

  showSelectedSummary?: boolean;

  accessibilityLabel?: string;
};

const WEEKDAYS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

export function AdvancedCareCalendar({
  value,
  onChange,
  minimumDate,
  maximumDate,
  blockedDates = [],
  markers = [],
  themeOverride,
  reduceMotionOverride,
  showSelectedSummary = true,
  accessibilityLabel = 'Calendar',
}: Props) {
  const clientTheme =
    useCaretakeTheme();

  const {
    preferences,
  } =
    useAccessibility();

  const theme =
    themeOverride ??
    clientTheme;

  const reduceMotion =
    reduceMotionOverride ??
    preferences.reduceMotion;

  const initialKey =
    value ||
    kampalaDateKey(
      new Date(),
    );

  const initial =
    parseDateKey(
      initialKey,
    );

  const [
    viewYear,
    setViewYear,
  ] =
    useState(
      initial.year,
    );

  const [
    viewMonth,
    setViewMonth,
  ] =
    useState(
      initial.month,
    );

  const monthX =
    useSharedValue(
      0,
    );

  const monthOpacity =
    useSharedValue(
      1,
    );

  const motion =
    reduceMotion
      ? ReduceMotion.Always
      : ReduceMotion.Never;

  useEffect(
    () => {
      if (!value) {
        return;
      }

      const next =
        parseDateKey(
          value,
        );

      setViewYear(
        next.year,
      );

      setViewMonth(
        next.month,
      );
    },
    [
      value,
    ],
  );

  const blocked =
    useMemo(
      () =>
        new Set(
          blockedDates,
        ),
      [
        blockedDates,
      ],
    );

  const markersByDate =
    useMemo(
      () => {
        const map =
          new Map<
            string,
            CalendarMarker[]
          >();

        for (
          const marker
          of markers
        ) {
          const current =
            map.get(
              marker.date,
            ) ?? [];

          current.push(
            marker,
          );

          map.set(
            marker.date,
            current,
          );
        }

        return map;
      },
      [
        markers,
      ],
    );

  const cells =
    useMemo(
      () => {
        const offset =
          mondayFirstWeekday(
            viewYear,
            viewMonth,
          );

        const count =
          daysInMonth(
            viewYear,
            viewMonth,
          );

        const result:
          Array<
            string | null
          > =
          Array.from(
            {
              length:
                offset,
            },
            () => null,
          );

        for (
          let day = 1;
          day <= count;
          day += 1
        ) {
          result.push(
            dateKeyFromParts(
              viewYear,
              viewMonth,
              day,
            ),
          );
        }

        while (
          result.length %
            7 !==
          0
        ) {
          result.push(
            null,
          );
        }

        return result;
      },
      [
        viewMonth,
        viewYear,
      ],
    );

  const today =
    kampalaDateKey(
      new Date(),
    );

  const previous =
    addMonths(
      viewYear,
      viewMonth,
      -1,
    );

  const next =
    addMonths(
      viewYear,
      viewMonth,
      1,
    );

  const canGoPrevious =
    !minimumDate ||
    compareDateKeys(
      dateKeyFromParts(
        previous.year,
        previous.month,
        daysInMonth(
          previous.year,
          previous.month,
        ),
      ),
      minimumDate,
    ) >= 0;

  const canGoNext =
    !maximumDate ||
    compareDateKeys(
      dateKeyFromParts(
        next.year,
        next.month,
        1,
      ),
      maximumDate,
    ) <= 0;

  const animateIn =
    useCallback(
      (
        direction:
          -1 | 1,
      ) => {
        monthX.value =
          reduceMotion
            ? 0
            : direction *
              24;

        monthOpacity.value =
          reduceMotion
            ? 1
            : 0.65;

        monthX.value =
          withTiming(
            0,
            {
              duration:
                190,
              easing:
                Easing.out(
                  Easing.cubic,
                ),
              reduceMotion:
                motion,
            },
          );

        monthOpacity.value =
          withTiming(
            1,
            {
              duration:
                180,
              reduceMotion:
                motion,
            },
          );
      },
      [
        monthOpacity,
        monthX,
        motion,
        reduceMotion,
      ],
    );

  const changeMonth =
    useCallback(
      (
        direction:
          -1 | 1,
      ) => {
        if (
          direction === -1 &&
          !canGoPrevious
        ) {
          monthX.value =
            withTiming(
              0,
              {
                duration:
                  120,
                reduceMotion:
                  motion,
              },
            );

          return;
        }

        if (
          direction === 1 &&
          !canGoNext
        ) {
          monthX.value =
            withTiming(
              0,
              {
                duration:
                  120,
                reduceMotion:
                  motion,
              },
            );

          return;
        }

        const target =
          addMonths(
            viewYear,
            viewMonth,
            direction,
          );

        setViewYear(
          target.year,
        );

        setViewMonth(
          target.month,
        );

        animateIn(
          direction,
        );
      },
      [
        animateIn,
        canGoNext,
        canGoPrevious,
        motion,
        monthX,
        viewMonth,
        viewYear,
      ],
    );

  const panResponder =
    useMemo(
      () =>
        PanResponder.create({
          onMoveShouldSetPanResponder:
            (
              _event,
              gesture,
            ) =>
              Math.abs(
                gesture.dx,
              ) >
                14 &&
              Math.abs(
                gesture.dx,
              ) >
                Math.abs(
                  gesture.dy,
                ),

          onPanResponderMove:
            (
              _event,
              gesture,
            ) => {
              if (
                reduceMotion
              ) {
                return;
              }

              monthX.value =
                Math.max(
                  -45,
                  Math.min(
                    45,
                    gesture.dx *
                      0.35,
                  ),
                );
            },

          onPanResponderRelease:
            (
              _event,
              gesture,
            ) => {
              if (
                gesture.dx >
                55
              ) {
                changeMonth(
                  -1,
                );

                return;
              }

              if (
                gesture.dx <
                -55
              ) {
                changeMonth(
                  1,
                );

                return;
              }

              monthX.value =
                withTiming(
                  0,
                  {
                    duration:
                      140,
                    reduceMotion:
                      motion,
                  },
                );
            },

          onPanResponderTerminate:
            () => {
              monthX.value =
                withTiming(
                  0,
                  {
                    duration:
                      140,
                    reduceMotion:
                      motion,
                  },
                );
            },
        }),
      [
        changeMonth,
        monthX,
        motion,
        reduceMotion,
      ],
    );

  const animatedMonthStyle =
    useAnimatedStyle(
      () => ({
        opacity:
          monthOpacity.value,

        transform: [
          {
            translateX:
              monthX.value,
          },
        ],
      }),
    );

  function markerColor(
    tone:
      CalendarMarkerTone =
        'PRIMARY',
  ) {
    switch (tone) {
      case 'SUCCESS':
        return theme
          .colors.success;

      case 'WARNING':
        return theme
          .colors.warning;

      case 'DANGER':
        return theme
          .colors.danger;

      case 'MUTED':
        return theme
          .colors.textTertiary;

      default:
        return theme
          .colors.primary;
    }
  }

  const selectedLabel =
    value
      ? formatDateKeyLong(
          value,
        )
      : '';

  return (
    <View
      accessibilityLabel={
        accessibilityLabel
      }
      style={[
        styles.root,
        {
          backgroundColor:
            theme.colors.surface,

          borderColor:
            theme.colors.border,
        },
      ]}
    >
      <View
        style={
          styles.monthHeader
        }
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          disabled={
            !canGoPrevious
          }
          onPress={() =>
            changeMonth(
              -1,
            )
          }
          style={[
            styles.navButton,
            {
              backgroundColor:
                theme.colors
                  .surfaceMuted,
            },

            !canGoPrevious &&
              styles.disabled,
          ]}
        >
          <Text
            style={[
              styles.navText,
              {
                color:
                  theme.colors
                    .primary,
              },
            ]}
          >
            ‹
          </Text>
        </Pressable>

        <View
          style={
            styles.monthCopy
          }
        >
          <Text
            style={[
              styles.monthEyebrow,
              {
                color:
                  theme.colors
                    .textSecondary,
              },
            ]}
          >
            CARE SCHEDULE
          </Text>

          <Text
            style={[
              styles.monthTitle,
              {
                color:
                  theme.colors
                    .text,
              },
            ]}
          >
            {formatCalendarMonth(
              viewYear,
              viewMonth,
            )}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          disabled={
            !canGoNext
          }
          onPress={() =>
            changeMonth(
              1,
            )
          }
          style={[
            styles.navButton,
            {
              backgroundColor:
                theme.colors
                  .surfaceMuted,
            },

            !canGoNext &&
              styles.disabled,
          ]}
        >
          <Text
            style={[
              styles.navText,
              {
                color:
                  theme.colors
                    .primary,
              },
            ]}
          >
            ›
          </Text>
        </Pressable>
      </View>

      <View
        style={
          styles.week
        }
      >
        {WEEKDAYS.map(
          weekday => (
            <Text
              key={
                weekday
              }
              style={[
                styles.weekday,
                {
                  color:
                    theme.colors
                      .textTertiary,
                },
              ]}
            >
              {weekday}
            </Text>
          ),
        )}
      </View>

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.grid,
          animatedMonthStyle,
        ]}
      >
        {cells.map(
          (
            key,
            index,
          ) => {
            if (!key) {
              return (
                <View
                  key={
                    'empty-' +
                    index
                  }
                  style={
                    styles.cell
                  }
                />
              );
            }

            const outside =
              (
                minimumDate &&
                compareDateKeys(
                  key,
                  minimumDate,
                ) < 0
              ) ||
              (
                maximumDate &&
                compareDateKeys(
                  key,
                  maximumDate,
                ) > 0
              );

            const isBlocked =
              blocked.has(
                key,
              );

            const disabled =
              Boolean(
                outside ||
                isBlocked,
              );

            const selected =
              value ===
              key;

            const isToday =
              today ===
              key;

            const dateMarkers =
              markersByDate.get(
                key,
              ) ?? [];

            const day =
              Number(
                key.slice(
                  -2,
                ),
              );

            const markerLabel =
              dateMarkers
                .map(
                  marker =>
                    marker.label,
                )
                .filter(
                  Boolean,
                )
                .join(', ');

            return (
              <View
                key={
                  key
                }
                style={
                  styles.cell
                }
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    formatDateKeyLong(
                      key,
                    ) +
                    (
                      markerLabel
                        ? ', ' +
                          markerLabel
                        : ''
                    )
                  }
                  accessibilityState={{
                    selected,
                    disabled,
                  }}
                  disabled={
                    disabled
                  }
                  onPress={() =>
                    onChange?.(
                      key,
                    )
                  }
                  style={({ pressed }) => [
                    styles.day,

                    {
                      borderColor:
                        isToday
                          ? theme
                              .colors
                              .primary
                          : 'transparent',

                      backgroundColor:
                        selected
                          ? theme
                              .colors
                              .primary
                          : pressed
                            ? theme
                                .colors
                                .primarySoft
                            : 'transparent',
                    },

                    disabled &&
                      styles.dayDisabled,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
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
                    {day}
                  </Text>

                  {dateMarkers.length >
                  0 ? (
                    <View
                      style={
                        styles.markerRow
                      }
                    >
                      {dateMarkers
                        .slice(
                          0,
                          3,
                        )
                        .map(
                          (
                            marker,
                            markerIndex,
                          ) => (
                            <View
                              key={
                                key +
                                '-' +
                                markerIndex
                              }
                              style={[
                                styles.marker,
                                {
                                  backgroundColor:
                                    selected
                                      ? theme
                                          .colors
                                          .textInverse
                                      : markerColor(
                                          marker.tone,
                                        ),
                                },
                              ]}
                            />
                          ),
                        )}
                    </View>
                  ) : null}
                </Pressable>
              </View>
            );
          },
        )}
      </Animated.View>

      {showSelectedSummary &&
      value ? (
        <View
          style={[
            styles.summary,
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
            Selected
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
            {selectedLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles =
  StyleSheet.create({
    root: {
      width: '100%',
      borderWidth: 1,
      borderRadius: 24,
      padding:
        14,
      overflow:
        'hidden',
    },

    monthHeader: {
      flexDirection:
        'row',
      alignItems:
        'center',
      gap:
        10,
      marginBottom:
        10,
    },

    monthCopy: {
      flex: 1,
      alignItems:
        'center',
    },

    monthEyebrow: {
      fontSize: 10,
      fontWeight:
        '800',
      letterSpacing:
        1.1,
    },

    monthTitle: {
      marginTop: 2,
      fontSize: 18,
      fontWeight:
        '800',
    },

    navButton: {
      width: 42,
      height: 42,
      borderRadius: 15,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    navText: {
      fontSize: 27,
      lineHeight: 30,
      fontWeight:
        '600',
    },

    week: {
      flexDirection:
        'row',
      marginBottom: 4,
    },

    weekday: {
      width:
        '14.285714%',
      textAlign:
        'center',
      fontSize: 11,
      fontWeight:
        '700',
      paddingVertical:
        7,
    },

    grid: {
      flexDirection:
        'row',
      flexWrap:
        'wrap',
    },

    cell: {
      width:
        '14.285714%',
      height: 52,
      alignItems:
        'center',
      justifyContent:
        'center',
    },

    day: {
      width: 42,
      height: 46,
      borderRadius: 17,
      alignItems:
        'center',
      justifyContent:
        'center',
      borderWidth: 1,
    },

    dayDisabled: {
      opacity: 0.27,
    },

    dayText: {
      fontSize: 14,
      fontWeight:
        '700',
    },

    markerRow: {
      position:
        'absolute',
      bottom: 5,
      flexDirection:
        'row',
      gap: 2,
    },

    marker: {
      width: 4,
      height: 4,
      borderRadius: 2,
    },

    summary: {
      marginTop: 12,
      paddingHorizontal:
        14,
      paddingVertical:
        11,
      borderRadius: 15,
    },

    summaryLabel: {
      fontSize: 11,
      fontWeight:
        '700',
    },

    summaryValue: {
      marginTop: 2,
      fontSize: 14,
      fontWeight:
        '700',
    },

    disabled: {
      opacity: 0.35,
    },
  });
