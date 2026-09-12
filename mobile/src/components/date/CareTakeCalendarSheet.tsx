import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useMemo,
  useState,
} from 'react';

import {
  mobileTheme as theme,
} from '@/design';

const WEEK = [
  'S',
  'M',
  'T',
  'W',
  'T',
  'F',
  'S',
];

function startOfDay(
  date: Date,
) {
  const next =
    new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function sameDay(
  a: Date,
  b: Date,
) {
  return (
    a.getFullYear() ===
      b.getFullYear() &&
    a.getMonth() ===
      b.getMonth() &&
    a.getDate() ===
      b.getDate()
  );
}

export function CareTakeCalendarSheet({
  visible,
  value,
  onClose,
  onChange,
  minimumDate = new Date(),
  maximumDate = new Date(
    Date.now() +
      90 *
        24 *
        60 *
        60 *
        1000,
  ),
}: {
  visible: boolean;
  value: Date;
  onClose: () => void;
  onChange: (
    value: Date,
  ) => void;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const [month, setMonth] =
    useState(
      new Date(
        value.getFullYear(),
        value.getMonth(),
        1,
      ),
    );

  const days =
    useMemo(() => {
      const first =
        new Date(
          month.getFullYear(),
          month.getMonth(),
          1,
        );

      const count =
        new Date(
          month.getFullYear(),
          month.getMonth() + 1,
          0,
        ).getDate();

      const cells:
        Array<
          Date | null
        > = [];

      for (
        let i = 0;
        i < first.getDay();
        i += 1
      ) {
        cells.push(null);
      }

      for (
        let day = 1;
        day <= count;
        day += 1
      ) {
        cells.push(
          new Date(
            month.getFullYear(),
            month.getMonth(),
            day,
          ),
        );
      }

      while (
        cells.length % 7 !==
        0
      ) {
        cells.push(null);
      }

      return cells;
    }, [month]);

  const min =
    startOfDay(
      minimumDate,
    ).getTime();

  const max =
    startOfDay(
      maximumDate,
    ).getTime();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={
        onClose
      }
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
      />

      <View style={styles.sheet}>
        <View style={styles.handle} />

        <View
          style={styles.header}
        >
          <View>
            <Text
              style={
                styles.eyebrow
              }
            >
              CHOOSE DATE
            </Text>

            <Text
              style={styles.title}
            >
              {month.toLocaleDateString(
                undefined,
                {
                  month: 'long',
                  year: 'numeric',
                },
              )}
            </Text>
          </View>

          <Pressable
            onPress={onClose}
            style={styles.done}
          >
            <Text
              style={
                styles.doneText
              }
            >
              Done
            </Text>
          </Pressable>
        </View>

        <View style={styles.monthNav}>
          <Pressable
            onPress={() =>
              setMonth(
                current =>
                  new Date(
                    current.getFullYear(),
                    current.getMonth() -
                      1,
                    1,
                  ),
              )
            }
            style={styles.navButton}
          >
            <Text
              style={styles.navText}
            >
              ‹
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              setMonth(
                current =>
                  new Date(
                    current.getFullYear(),
                    current.getMonth() +
                      1,
                    1,
                  ),
              )
            }
            style={styles.navButton}
          >
            <Text
              style={styles.navText}
            >
              ›
            </Text>
          </Pressable>
        </View>

        <View style={styles.week}>
          {WEEK.map(
            (item, index) => (
              <Text
                key={`${item}-${index}`}
                style={
                  styles.weekday
                }
              >
                {item}
              </Text>
            ),
          )}
        </View>

        <ScrollView
          contentContainerStyle={
            styles.grid
          }
        >
          {days.map(
            (date, index) => {
              if (!date) {
                return (
                  <View
                    key={`empty-${index}`}
                    style={
                      styles.cell
                    }
                  />
                );
              }

              const time =
                startOfDay(
                  date,
                ).getTime();

              const disabled =
                time < min ||
                time > max;

              const selected =
                sameDay(
                  date,
                  value,
                );

              return (
                <View
                  key={
                    date.toISOString()
                  }
                  style={
                    styles.cell
                  }
                >
                  <Pressable
                    disabled={
                      disabled
                    }
                    onPress={() => {
                      const next =
                        new Date(
                          value,
                        );

                      next.setFullYear(
                        date.getFullYear(),
                        date.getMonth(),
                        date.getDate(),
                      );

                      onChange(
                        next,
                      );
                    }}
                    style={[
                      styles.day,
                      selected &&
                        styles.daySelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        disabled &&
                          styles.dayDisabled,
                        selected &&
                          styles.dayTextSelected,
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </Pressable>
                </View>
              );
            },
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles =
  StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor:
        'rgba(21,21,33,0.28)',
    },

    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      maxHeight: '78%',
      paddingHorizontal:
        theme.spacing.lg,
      paddingBottom:
        theme.spacing.xl,
      borderTopLeftRadius:
        theme.radius.xl,
      borderTopRightRadius:
        theme.radius.xl,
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
      alignSelf: 'center',
      marginTop:
        theme.spacing.sm,
    },

    header: {
      marginTop:
        theme.spacing.md,
      flexDirection: 'row',
      justifyContent:
        'space-between',
      alignItems: 'center',
    },

    eyebrow: {
      ...theme.typography.label,
      color:
        theme.colors.primary,
    },

    title: {
      ...theme.typography.title,
      color: theme.colors.text,
      marginTop: 3,
    },

    done: {
      minHeight:
        theme.touch.minimum,
      paddingHorizontal:
        theme.spacing.md,
      justifyContent:
        'center',
      borderRadius:
        theme.radius.pill,
      backgroundColor:
        theme.colors.primarySoft,
    },

    doneText: {
      ...theme.typography.button,
      color:
        theme.colors.primary,
    },

    monthNav: {
      flexDirection: 'row',
      justifyContent:
        'flex-end',
      gap:
        theme.spacing.sm,
      marginTop:
        theme.spacing.sm,
    },

    navButton: {
      width:
        theme.touch.minimum,
      height:
        theme.touch.minimum,
      borderRadius:
        theme.radius.pill,
      alignItems: 'center',
      justifyContent:
        'center',
      backgroundColor:
        theme.colors
          .surfaceMuted,
    },

    navText: {
      ...theme.typography.title,
      color:
        theme.colors.primary,
    },

    week: {
      flexDirection: 'row',
      marginTop:
        theme.spacing.md,
    },

    weekday: {
      ...theme.typography.caption,
      width: `${100 / 7}%`,
      textAlign: 'center',
      color:
        theme.colors
          .textTertiary,
    },

    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingTop:
        theme.spacing.xs,
    },

    cell: {
      width: `${100 / 7}%`,
      aspectRatio: 1,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    day: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent:
        'center',
    },

    daySelected: {
      backgroundColor:
        theme.colors.primary,
    },

    dayText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.text,
    },

    dayDisabled: {
      color:
        theme.colors
          .textTertiary,
      opacity: 0.45,
    },

    dayTextSelected: {
      color:
        theme.colors.textInverse,
    },
  });
