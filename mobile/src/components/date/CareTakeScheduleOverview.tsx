
import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useCaretakeTheme,
} from '@/hooks/use-caretake-theme';

import {
  formatDateKeyLong,
  kampalaDateKey,
} from '@/features/contracts/schedule/calendar-utils';

import {
  AdvancedCareCalendar,
  type CalendarMarker,
  type CalendarMarkerTone,
} from './AdvancedCareCalendar';

type CalendarTheme =
  ReturnType<
    typeof useCaretakeTheme
  >;

export type ScheduleOverviewItem = {
  id: string;

  scheduledStartAt: string;

  label: string;

  detail?: string;

  status?: string;
};

type Props = {
  items:
    ScheduleOverviewItem[];

  onOpenItem?: (
    id: string,
  ) => void;

  themeOverride?:
    CalendarTheme;

  reduceMotionOverride?:
    boolean;
};

function toneForStatus(
  status?: string,
):
  CalendarMarkerTone {
  switch (
    status
  ) {
    case 'COMPLETED':
    case 'COMPLETED_AUTO':
      return 'SUCCESS';

    case 'CANCELLED':
    case 'CANCELLED_BY_CLIENT':
    case 'SERVICE_FAILURE':
      return 'DANGER';

    case 'TIME_CHANGE_REQUESTED':
    case 'RELIEF_REQUESTED':
    case 'RELIEF_MATCHING':
      return 'WARNING';

    default:
      return 'PRIMARY';
  }
}

export function CareTakeScheduleOverview({
  items,
  onOpenItem,
  themeOverride,
  reduceMotionOverride,
}: Props) {
  const clientTheme =
    useCaretakeTheme();

  const theme =
    themeOverride ??
    clientTheme;

  const sorted =
    useMemo(
      () =>
        [
          ...items,
        ].sort(
          (
            left,
            right,
          ) =>
            new Date(
              left.scheduledStartAt,
            ).getTime() -
            new Date(
              right.scheduledStartAt,
            ).getTime(),
        ),
      [
        items,
      ],
    );

  const firstDate =
    sorted.length
      ? kampalaDateKey(
          sorted[0]
            .scheduledStartAt,
        )
      : kampalaDateKey(
          new Date(),
        );

  const [
    selectedDate,
    setSelectedDate,
  ] =
    useState(
      firstDate,
    );

  useEffect(
    () => {
      if (
        sorted.length &&
        !sorted.some(
          item =>
            kampalaDateKey(
              item
                .scheduledStartAt,
            ) ===
            selectedDate,
        )
      ) {
        setSelectedDate(
          firstDate,
        );
      }
    },
    [
      firstDate,
      selectedDate,
      sorted,
    ],
  );

  if (
    items.length ===
    0
  ) {
    return null;
  }

  const markers:
    CalendarMarker[] =
    sorted.map(
      item => ({
        date:
          kampalaDateKey(
            item.scheduledStartAt,
          ),

        label:
          item.label,

        tone:
          toneForStatus(
            item.status,
          ),
      }),
    );

  const selectedItems =
    sorted.filter(
      item =>
        kampalaDateKey(
          item.scheduledStartAt,
        ) ===
        selectedDate,
    );

  return (
    <View
      style={
        styles.root
      }
    >
      <AdvancedCareCalendar
        value={
          selectedDate
        }
        onChange={
          setSelectedDate
        }
        markers={
          markers
        }
        themeOverride={
          theme
        }
        reduceMotionOverride={
          reduceMotionOverride
        }
        showSelectedSummary={
          false
        }
        accessibilityLabel="Care schedule calendar"
      />

      <View
        style={[
          styles.details,
          {
            backgroundColor:
              theme.colors
                .surface,

            borderColor:
              theme.colors
                .border,
          },
        ]}
      >
        <Text
          style={[
            styles.date,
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

        {selectedItems.length ? (
          selectedItems.map(
            item => (
              <Pressable
                key={
                  item.id
                }
                disabled={
                  !onOpenItem
                }
                onPress={() =>
                  onOpenItem?.(
                    item.id,
                  )
                }
                style={[
                  styles.event,
                  {
                    borderTopColor:
                      theme.colors
                        .divider,
                  },
                ]}
              >
                <View
                  style={[
                    styles.eventDot,
                    {
                      backgroundColor:
                        toneForStatus(
                          item.status,
                        ) ===
                        'SUCCESS'
                          ? theme
                              .colors
                              .success
                          : toneForStatus(
                                item.status,
                              ) ===
                              'DANGER'
                            ? theme
                                .colors
                                .danger
                            : toneForStatus(
                                  item.status,
                                ) ===
                                'WARNING'
                              ? theme
                                  .colors
                                  .warning
                              : theme
                                  .colors
                                  .primary,
                    },
                  ]}
                />

                <View
                  style={
                    styles.eventCopy
                  }
                >
                  <Text
                    style={[
                      styles.eventLabel,
                      {
                        color:
                          theme.colors
                            .text,
                      },
                    ]}
                  >
                    {item.label}
                  </Text>

                  {item.detail ? (
                    <Text
                      style={[
                        styles.eventDetail,
                        {
                          color:
                            theme.colors
                              .textSecondary,
                        },
                      ]}
                    >
                      {item.detail}
                    </Text>
                  ) : null}
                </View>

                {onOpenItem ? (
                  <Text
                    style={[
                      styles.chevron,
                      {
                        color:
                          theme.colors
                            .primary,
                      },
                    ]}
                  >
                    ›
                  </Text>
                ) : null}
              </Pressable>
            ),
          )
        ) : (
          <Text
            style={[
              styles.empty,
              {
                color:
                  theme.colors
                    .textSecondary,
              },
            ]}
          >
            No care is scheduled on this date.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles =
  StyleSheet.create({
    root: {
      gap: 10,
      marginBottom:
        14,
    },

    details: {
      borderWidth: 1,
      borderRadius: 18,
      paddingHorizontal:
        14,
      paddingVertical:
        12,
    },

    date: {
      fontSize: 15,
      fontWeight:
        '800',
      marginBottom: 3,
    },

    event: {
      minHeight: 56,
      flexDirection:
        'row',
      alignItems:
        'center',
      gap: 10,
      borderTopWidth:
        StyleSheet.hairlineWidth,
      marginTop: 9,
      paddingTop: 9,
    },

    eventDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },

    eventCopy: {
      flex: 1,
    },

    eventLabel: {
      fontSize: 14,
      fontWeight:
        '700',
    },

    eventDetail: {
      fontSize: 12,
      lineHeight: 17,
      marginTop: 2,
    },

    chevron: {
      fontSize: 23,
      fontWeight:
        '600',
    },

    empty: {
      paddingVertical:
        12,
      fontSize: 13,
    },
  });
