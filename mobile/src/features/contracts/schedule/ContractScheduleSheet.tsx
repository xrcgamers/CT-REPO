import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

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
  mondayFirstWeekday,
  parseDateKey,
} from './calendar-utils';

const WEEKDAYS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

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

      return `${String(
        hours,
      ).padStart(
        2,
        '0',
      )}:${String(
        minutes,
      ).padStart(
        2,
        '0',
      )}`;
    },
  );

type Props = {
  visible: boolean;

  mode:
    | 'SINGLE'
    | 'MULTIPLE';

  title?: string;

  initialDate:
    string;

  initialTime:
    string;

  minimumDate:
    string;

  maximumDate:
    string;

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

  const styles =
    createStyles(
      theme,
    );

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

  const initialParts =
    parseDateKey(
      initialDate,
    );

  const [
    viewYear,
    setViewYear,
  ] =
    useState(
      initialParts.year,
    );

  const [
    viewMonth,
    setViewMonth,
  ] =
    useState(
      initialParts.month,
    );

  const backdrop =
    useRef(
      new Animated.Value(
        0,
      ),
    ).current;

  const translateY =
    useRef(
      new Animated.Value(
        600,
      ),
    ).current;

  const monthOpacity =
    useRef(
      new Animated.Value(
        1,
      ),
    ).current;

  const monthTranslate =
    useRef(
      new Animated.Value(
        0,
      ),
    ).current;

  const selectedScale =
    useRef(
      new Animated.Value(
        1,
      ),
    ).current;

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

      const parts =
        parseDateKey(
          initialDate,
        );

      setViewYear(
        parts.year,
      );

      setViewMonth(
        parts.month,
      );

      backdrop.setValue(
        0,
      );

      translateY.setValue(
        600,
      );

      Animated.parallel([
        Animated.timing(
          backdrop,
          {
            toValue: 1,
            duration: 220,
            useNativeDriver:
              true,
          },
        ),

        Animated.spring(
          translateY,
          {
            toValue: 0,
            damping: 22,
            stiffness: 210,
            mass: 0.85,
            useNativeDriver:
              true,
          },
        ),
      ]).start();
    },
    [
      visible,
      initialDate,
      initialTime,
      backdrop,
      translateY,
    ],
  );

  const occupied =
    useMemo(
      () =>
        new Set(
          occupiedDates,
        ),
      [
        occupiedDates,
      ],
    );

  const cells =
    useMemo(
      () => {
        const firstOffset =
          mondayFirstWeekday(
            viewYear,
            viewMonth,
          );

        const numberOfDays =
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
                firstOffset,
            },
            () => null,
          );

        for (
          let day = 1;
          day <=
          numberOfDays;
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
        viewYear,
        viewMonth,
      ],
    );

  function closeAnimated() {
    if (busy) {
      return;
    }

    Animated.parallel([
      Animated.timing(
        backdrop,
        {
          toValue: 0,
          duration: 180,
          useNativeDriver:
            true,
        },
      ),

      Animated.timing(
        translateY,
        {
          toValue: 600,
          duration: 220,
          useNativeDriver:
            true,
        },
      ),
    ]).start(
      () =>
        onClose(),
    );
  }

  function changeMonth(
    direction:
      -1 | 1,
  ) {
    Animated.parallel([
      Animated.timing(
        monthOpacity,
        {
          toValue: 0,
          duration: 110,
          useNativeDriver:
            true,
        },
      ),

      Animated.timing(
        monthTranslate,
        {
          toValue:
            direction *
            -24,

          duration: 110,

          useNativeDriver:
            true,
        },
      ),
    ]).start(
      () => {
        const next =
          addMonths(
            viewYear,
            viewMonth,
            direction,
          );

        setViewYear(
          next.year,
        );

        setViewMonth(
          next.month,
        );

        monthTranslate.setValue(
          direction *
            24,
        );

        Animated.parallel([
          Animated.timing(
            monthOpacity,
            {
              toValue: 1,
              duration: 160,
              useNativeDriver:
                true,
            },
          ),

          Animated.spring(
            monthTranslate,
            {
              toValue: 0,
              damping: 18,
              stiffness: 220,
              useNativeDriver:
                true,
            },
          ),
        ]).start();
      },
    );
  }

  function selectDate(
    key: string,
  ) {
    setSelectedDate(
      key,
    );

    selectedScale.setValue(
      0.78,
    );

    Animated.spring(
      selectedScale,
      {
        toValue: 1,
        damping: 9,
        stiffness: 320,
        useNativeDriver:
          true,
      },
    ).start();
  }

  const today =
    new Intl.DateTimeFormat(
      'en-CA',
      {
        timeZone:
          'Africa/Kampala',

        year:
          'numeric',

        month:
          '2-digit',

        day:
          '2-digit',
      },
    ).format(
      new Date(),
    );

  return (
    <Modal
      visible={
        visible
      }
      transparent
      animationType="none"
      onRequestClose={
        closeAnimated
      }
    >
      <View
        style={
          styles.modalRoot
        }
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdrop,

            {
              opacity:
                backdrop,
            },
          ]}
        />

        <Pressable
          style={
            StyleSheet.absoluteFill
          }
          onPress={
            closeAnimated
          }
        />

        <Animated.View
          style={[
            styles.sheet,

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
            style={
              styles.handle
            }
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
                style={
                  styles.eyebrow
                }
              >
                CONTRACT CARE
              </Text>

              <Text
                style={
                  styles.title
                }
              >
                {title}
              </Text>
            </View>

            <Pressable
              disabled={
                busy
              }
              onPress={
                closeAnimated
              }
              style={
                styles.close
              }
            >
              <Text
                style={
                  styles.closeText
                }
              >
                ×
              </Text>
            </Pressable>
          </View>

          {mode ===
          'SINGLE' ? (
            <>
              <View
                style={
                  styles.monthHeader
                }
              >
                <Pressable
                  disabled={
                    busy
                  }
                  onPress={() =>
                    changeMonth(
                      -1,
                    )
                  }
                  style={
                    styles.monthButton
                  }
                >
                  <Text
                    style={
                      styles.monthArrow
                    }
                  >
                    ‹
                  </Text>
                </Pressable>

                <Animated.Text
                  style={[
                    styles.monthTitle,

                    {
                      opacity:
                        monthOpacity,

                      transform: [
                        {
                          translateX:
                            monthTranslate,
                        },
                      ],
                    },
                  ]}
                >
                  {formatCalendarMonth(
                    viewYear,
                    viewMonth,
                  )}
                </Animated.Text>

                <Pressable
                  disabled={
                    busy
                  }
                  onPress={() =>
                    changeMonth(
                      1,
                    )
                  }
                  style={
                    styles.monthButton
                  }
                >
                  <Text
                    style={
                      styles.monthArrow
                    }
                  >
                    ›
                  </Text>
                </Pressable>
              </View>

              <View
                style={
                  styles.weekHeader
                }
              >
                {WEEKDAYS.map(
                  day => (
                    <Text
                      key={
                        day
                      }
                      style={
                        styles.weekText
                      }
                    >
                      {day}
                    </Text>
                  ),
                )}
              </View>

              <Animated.View
                style={{
                  opacity:
                    monthOpacity,

                  transform: [
                    {
                      translateX:
                        monthTranslate,
                    },
                  ],
                }}
              >
                <View
                  style={
                    styles.calendarGrid
                  }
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
                              `empty-${index}`
                            }
                            style={
                              styles.dayCell
                            }
                          />
                        );
                      }

                      const day =
                        Number(
                          key.slice(
                            -2,
                          ),
                        );

                      const outside =
                        compareDateKeys(
                          key,
                          minimumDate,
                        ) <
                          0 ||
                        compareDateKeys(
                          key,
                          maximumDate,
                        ) >
                          0;

                      const occupiedByOther =
                        occupied.has(
                          key,
                        ) &&
                        key !==
                          originalDate;

                      const disabled =
                        outside ||
                        occupiedByOther;

                      const selected =
                        key ===
                        selectedDate;

                      const isToday =
                        key ===
                        today;

                      return (
                        <Pressable
                          key={
                            key
                          }
                          disabled={
                            disabled ||
                            busy
                          }
                          onPress={() =>
                            selectDate(
                              key,
                            )
                          }
                          style={
                            styles.dayCell
                          }
                        >
                          <Animated.View
                            style={[
                              styles.dayCircle,

                              isToday &&
                                styles.todayCircle,

                              selected &&
                                styles.selectedDay,

                              disabled &&
                                styles.disabledDay,

                              selected && {
                                transform: [
                                  {
                                    scale:
                                      selectedScale,
                                  },
                                ],
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayText,

                                selected &&
                                  styles.selectedDayText,

                                disabled &&
                                  styles.disabledDayText,
                              ]}
                            >
                              {day}
                            </Text>
                          </Animated.View>

                          {occupied.has(
                            key,
                          ) ? (
                            <View
                              style={[
                                styles.dot,

                                selected &&
                                  styles.dotSelected,
                              ]}
                            />
                          ) : null}
                        </Pressable>
                      );
                    },
                  )}
                </View>
              </Animated.View>

              <View
                style={
                  styles.selectionSummary
                }
              >
                <Text
                  style={
                    styles.selectionLabel
                  }
                >
                  Selected date
                </Text>

                <Text
                  style={
                    styles.selectionValue
                  }
                >
                  {formatDateKeyLong(
                    selectedDate,
                  )}
                </Text>
              </View>
            </>
          ) : (
            <View
              style={
                styles.batchNotice
              }
            >
              <Text
                style={
                  styles.batchCount
                }
              >
                {selectedCount}
              </Text>

              <View
                style={
                  styles.flex
                }
              >
                <Text
                  style={
                    styles.batchTitle
                  }
                >
                  care sessions selected
                </Text>

                <Text
                  style={
                    styles.batchBody
                  }
                >
                  Their existing dates will stay unchanged. Choose a new start time for all selected sessions.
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
              style={
                styles.timeTitle
              }
            >
              Start time
            </Text>

            <Text
              style={
                styles.timeSubtitle
              }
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
                      style={({
                        pressed,
                      }) => [
                        styles.timeChip,

                        selected &&
                          styles.timeChipSelected,

                        pressed &&
                          styles.timeChipPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.timeChipText,

                          selected &&
                            styles.timeChipTextSelected,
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
              styles.applyButton,

              busy &&
                styles.disabled,
            ]}
          >
            <Text
              style={
                styles.applyText
              }
            >
              {busy
                ? 'Applying…'
                : mode ===
                    'SINGLE'
                  ? 'Apply schedule change'
                  : `Change ${selectedCount} sessions`}
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

function createStyles(
  theme:
    ReturnType<
      typeof useCaretakeTheme
    >,
) {
  const width =
    Dimensions.get(
      'window',
    ).width;

  const dayWidth =
    Math.floor(
      (
        Math.min(
          width,
          520,
        ) -
        40
      ) /
        7,
    );

  return StyleSheet.create({
    modalRoot: {
      flex: 1,
      justifyContent:
        'flex-end',
    },

    backdrop: {
  ...StyleSheet.absoluteFill,

  backgroundColor:
    '#000',
},

    sheet: {
      maxHeight:
        '94%',

      paddingHorizontal:
        20,

      paddingTop:
        10,

      paddingBottom:
        28,

      borderTopLeftRadius:
        28,

      borderTopRightRadius:
        28,

      backgroundColor:
        theme.colors.surface,

      borderWidth: 1,

      borderColor:
        theme.colors.border,
    },

    handle: {
      alignSelf:
        'center',

      width: 42,
      height: 5,

      borderRadius:
        999,

      marginBottom:
        16,

      backgroundColor:
        theme.colors.border,
    },

    header: {
      flexDirection:
        'row',

      alignItems:
        'center',

      gap: 12,

      marginBottom:
        18,
    },

    flex: {
      flex: 1,
    },

    eyebrow: {
      ...theme.typography.label,

      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.pageTitle,

      marginTop: 2,

      color:
        theme.colors.text,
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

      backgroundColor:
        theme.colors.surfaceMuted,
    },

    closeText: {
      fontSize: 27,

      lineHeight: 30,

      color:
        theme.colors.textSecondary,
    },

    monthHeader: {
      flexDirection:
        'row',

      alignItems:
        'center',

      justifyContent:
        'space-between',

      marginBottom:
        10,
    },

    monthButton: {
      width: 42,
      height: 42,

      borderRadius:
        14,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.surfaceMuted,
    },

    monthArrow: {
      fontSize: 28,

      color:
        theme.colors.primary,
    },

    monthTitle: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.text,
    },

    weekHeader: {
      flexDirection:
        'row',

      alignSelf:
        'center',
    },

    weekText: {
      width:
        dayWidth,

      textAlign:
        'center',

      paddingVertical:
        7,

      ...theme.typography.caption,

      color:
        theme.colors.textSecondary,
    },

    calendarGrid: {
      alignSelf:
        'center',

      flexDirection:
        'row',

      flexWrap:
        'wrap',

      width:
        dayWidth *
        7,
    },

    dayCell: {
      width:
        dayWidth,

      height: 52,

      alignItems:
        'center',

      justifyContent:
        'center',
    },

    dayCircle: {
      width: 38,
      height: 38,

      borderRadius:
        19,

      alignItems:
        'center',

      justifyContent:
        'center',
    },

    todayCircle: {
      borderWidth: 1,

      borderColor:
        theme.colors.primary,
    },

    selectedDay: {
      backgroundColor:
        theme.colors.primary,

      borderColor:
        theme.colors.primary,
    },

    disabledDay: {
      opacity:
        0.26,
    },

    dayText: {
      ...theme.typography.body,

      color:
        theme.colors.text,
    },

    selectedDayText: {
      color:
        theme.colors.textInverse,
    },

    disabledDayText: {
      color:
        theme.colors.textSecondary,
    },

    dot: {
      position:
        'absolute',

      bottom: 3,

      width: 4,
      height: 4,

      borderRadius:
        2,

      backgroundColor:
        theme.colors.primary,
    },

    dotSelected: {
      backgroundColor:
        theme.colors.textInverse,
    },

    selectionSummary: {
      marginTop: 12,

      padding:
        14,

      borderRadius:
        16,

      backgroundColor:
        theme.colors.primarySoft,
    },

    selectionLabel: {
      ...theme.typography.caption,

      color:
        theme.colors.textSecondary,
    },

    selectionValue: {
      ...theme.typography.headline,

      marginTop: 3,

      color:
        theme.colors.text,
    },

    batchNotice: {
      flexDirection:
        'row',

      alignItems:
        'center',

      gap: 14,

      padding:
        16,

      borderRadius:
        18,

      backgroundColor:
        theme.colors.primarySoft,
    },

    batchCount: {
      fontSize: 34,

      fontWeight:
        '700',

      color:
        theme.colors.primary,
    },

    batchTitle: {
      ...theme.typography.headline,

      color:
        theme.colors.text,
    },

    batchBody: {
      ...theme.typography.caption,

      marginTop: 3,

      color:
        theme.colors.textSecondary,
    },

    timeSection: {
      marginTop:
        18,
    },

    timeTitle: {
      ...theme.typography.sectionTitle,

      color:
        theme.colors.text,
    },

    timeSubtitle: {
      ...theme.typography.caption,

      marginTop: 2,

      color:
        theme.colors.textSecondary,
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

      minHeight:
        44,

      paddingHorizontal:
        14,

      borderRadius:
        14,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.surfaceMuted,

      borderWidth: 1,

      borderColor:
        theme.colors.border,

      transform: [
        {
          scale: 1,
        },
      ],
    },

    timeChipSelected: {
      backgroundColor:
        theme.colors.primary,

      borderColor:
        theme.colors.primary,
    },

    timeChipPressed: {
      transform: [
        {
          scale:
            0.94,
        },
      ],
    },

    timeChipText: {
      ...theme.typography.button,

      color:
        theme.colors.text,
    },

    timeChipTextSelected: {
      color:
        theme.colors.textInverse,
    },

    applyButton: {
      marginTop:
        8,

      minHeight:
        54,

      borderRadius:
        17,

      alignItems:
        'center',

      justifyContent:
        'center',

      backgroundColor:
        theme.colors.primary,
    },

    applyText: {
      ...theme.typography.button,

      color:
        theme.colors.textInverse,
    },

    disabled: {
      opacity:
        0.5,
    },
  });
}
