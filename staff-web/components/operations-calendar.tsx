'use client';

import Link from 'next/link';

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Filter,
  RotateCcw,
  Search,
} from 'lucide-react';

import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import {
  useMemo,
  useState,
} from 'react';

export type StaffCalendarEvent = {
  id: string;

  source:
    | 'BOOKING'
    | 'LIVE_SESSION'
    | 'CONTRACT_SESSION';

  publicCode: string;

  scheduledStartAt: string;

  scheduledEndAt?: string | null;

  serviceType?: string | null;

  status: string;

  clientName?: string | null;

  caretakerName?: string | null;

  href: string;

  contractCode?: string | null;
};

type ViewMode =
  | 'MONTH'
  | 'WEEK';

type Props = {
  events:
    StaffCalendarEvent[];

  loading?: boolean;
};

const KAMPALA_TIME_ZONE =
  'Africa/Kampala';

const SOURCE_LABELS:
  Record<
    StaffCalendarEvent['source'],
    string
  > = {
    BOOKING:
      'Booking',

    LIVE_SESSION:
      'Live session',

    CONTRACT_SESSION:
      'Contract care',
  };

function pretty(
  value?: string | null,
) {
  if (!value) {
    return 'Unknown';
  }

  return value
    .replaceAll(
      '_',
      ' ',
    )
    .toLowerCase()
    .replace(
      /\b\w/g,
      character =>
        character.toUpperCase(),
    );
}

function kampalaDateParts(
  value:
    string | Date,
) {
  const date =
    typeof value ===
    'string'
      ? new Date(value)
      : value;

  const parts =
    new Intl.DateTimeFormat(
      'en-CA',
      {
        timeZone:
          KAMPALA_TIME_ZONE,

        year:
          'numeric',

        month:
          '2-digit',

        day:
          '2-digit',
      },
    ).formatToParts(
      date,
    );

  const get =
    (
      type: string,
    ) =>
      parts.find(
        part =>
          part.type ===
          type,
      )?.value ??
      '';

  return {
    year:
      Number(
        get('year'),
      ),

    month:
      Number(
        get('month'),
      ),

    day:
      Number(
        get('day'),
      ),
  };
}

function kampalaCalendarDate(
  value:
    string | Date,
) {
  const parts =
    kampalaDateParts(
      value,
    );

  return new Date(
    parts.year,
    parts.month - 1,
    parts.day,
    12,
    0,
    0,
    0,
  );
}

function dateKey(
  value: Date,
) {
  return format(
    value,
    'yyyy-MM-dd',
  );
}

function eventDateKey(
  event:
    StaffCalendarEvent,
) {
  return dateKey(
    kampalaCalendarDate(
      event.scheduledStartAt,
    ),
  );
}

function timeLabel(
  value: string,
) {
  return new Intl.DateTimeFormat(
    'en-UG',
    {
      timeZone:
        KAMPALA_TIME_ZONE,

      hour:
        'numeric',

      minute:
        '2-digit',
    },
  ).format(
    new Date(value),
  );
}

function longDate(
  value: Date,
) {
  return new Intl.DateTimeFormat(
    'en-UG',
    {
      weekday:
        'long',

      day:
        'numeric',

      month:
        'long',

      year:
        'numeric',
    },
  ).format(value);
}

function statusTone(
  status: string,
) {
  const value =
    status.toUpperCase();

  if (
    [
      'COMPLETED',
      'COMPLETED_AUTO',
      'CONFIRMED',
      'ACTIVE',
      'SUCCESSFUL',
    ].includes(
      value,
    )
  ) {
    return {
      dot:
        'bg-emerald-500',

      badge:
        'bg-emerald-50 text-emerald-700 ring-emerald-200',
    };
  }

  if (
    [
      'CANCELLED',
      'CANCELLED_BY_CLIENT',
      'SERVICE_FAILURE',
      'FAILED',
      'DISPUTED',
      'TERMINATED',
    ].includes(
      value,
    )
  ) {
    return {
      dot:
        'bg-red-500',

      badge:
        'bg-red-50 text-red-700 ring-red-200',
    };
  }

  if (
    [
      'MATCHING',
      'PENDING',
      'IN_PROGRESS',
      'TIME_CHANGE_REQUESTED',
      'RELIEF_REQUESTED',
      'RELIEF_MATCHING',
      'COMPLETION_REQUESTED',
    ].includes(
      value,
    )
  ) {
    return {
      dot:
        'bg-amber-500',

      badge:
        'bg-amber-50 text-amber-700 ring-amber-200',
    };
  }

  return {
    dot:
      'bg-cyan-600',

    badge:
      'bg-cyan-50 text-cyan-800 ring-cyan-200',
  };
}

export function OperationsCalendar({
  events,
  loading = false,
}: Props) {
  const today =
    kampalaCalendarDate(
      new Date(),
    );

  const [
    cursor,
    setCursor,
  ] =
    useState(
      today,
    );

  const [
    selectedDate,
    setSelectedDate,
  ] =
    useState(
      today,
    );

  const [
    viewMode,
    setViewMode,
  ] =
    useState<ViewMode>(
      'MONTH',
    );

  const [
    serviceFilter,
    setServiceFilter,
  ] =
    useState(
      'ALL',
    );

  const [
    statusFilter,
    setStatusFilter,
  ] =
    useState(
      'ALL',
    );

  const [
    sourceFilter,
    setSourceFilter,
  ] =
    useState(
      'ALL',
    );

  const [
    search,
    setSearch,
  ] =
    useState('');

  const serviceOptions =
    useMemo(
      () =>
        Array.from(
          new Set(
            events
              .map(
                event =>
                  event.serviceType,
              )
              .filter(
                (
                  value,
                ): value is string =>
                  Boolean(
                    value,
                  ),
              ),
          ),
        ).sort(),
      [
        events,
      ],
    );

  const statusOptions =
    useMemo(
      () =>
        Array.from(
          new Set(
            events
              .map(
                event =>
                  event.status,
              )
              .filter(
                Boolean,
              ),
          ),
        ).sort(),
      [
        events,
      ],
    );

  const filtered =
    useMemo(
      () => {
        const term =
          search
            .trim()
            .toLowerCase();

        return events.filter(
          event => {
            if (
              serviceFilter !==
                'ALL' &&
              event.serviceType !==
                serviceFilter
            ) {
              return false;
            }

            if (
              statusFilter !==
                'ALL' &&
              event.status !==
                statusFilter
            ) {
              return false;
            }

            if (
              sourceFilter !==
                'ALL' &&
              event.source !==
                sourceFilter
            ) {
              return false;
            }

            if (!term) {
              return true;
            }

            const haystack =
              [
                event.publicCode,
                event.clientName,
                event.caretakerName,
                event.serviceType,
                event.status,
                event.contractCode,
              ]
                .filter(
                  Boolean,
                )
                .join(' ')
                .toLowerCase();

            return haystack.includes(
              term,
            );
          },
        );
      },
      [
        events,
        search,
        serviceFilter,
        sourceFilter,
        statusFilter,
      ],
    );

  const eventsByDate =
    useMemo(
      () => {
        const map =
          new Map<
            string,
            StaffCalendarEvent[]
          >();

        for (
          const event
          of filtered
        ) {
          const key =
            eventDateKey(
              event,
            );

          const existing =
            map.get(
              key,
            ) ?? [];

          existing.push(
            event,
          );

          map.set(
            key,
            existing.sort(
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
          );
        }

        return map;
      },
      [
        filtered,
      ],
    );

  const monthDays =
    useMemo(
      () => {
        const start =
          startOfWeek(
            startOfMonth(
              cursor,
            ),
            {
              weekStartsOn: 1,
            },
          );

        const end =
          endOfWeek(
            endOfMonth(
              cursor,
            ),
            {
              weekStartsOn: 1,
            },
          );

        const days:
          Date[] = [];

        let current =
          start;

        while (
          current <= end
        ) {
          days.push(
            current,
          );

          current =
            addDays(
              current,
              1,
            );
        }

        return days;
      },
      [
        cursor,
      ],
    );

  const weekDays =
    useMemo(
      () => {
        const start =
          startOfWeek(
            cursor,
            {
              weekStartsOn: 1,
            },
          );

        return Array.from(
          {
            length: 7,
          },
          (
            _,
            index,
          ) =>
            addDays(
              start,
              index,
            ),
        );
      },
      [
        cursor,
      ],
    );

  const selectedEvents =
    eventsByDate.get(
      dateKey(
        selectedDate,
      ),
    ) ?? [];

  const visibleDays =
    viewMode ===
    'MONTH'
      ? monthDays
      : weekDays;

  const activeFilters =
    [
      serviceFilter !==
        'ALL',
      statusFilter !==
        'ALL',
      sourceFilter !==
        'ALL',
      Boolean(
        search.trim(),
      ),
    ].filter(
      Boolean,
    ).length;

  function previousPeriod() {
    setCursor(
      current =>
        viewMode ===
        'MONTH'
          ? addMonths(
              current,
              -1,
            )
          : addWeeks(
              current,
              -1,
            ),
    );
  }

  function nextPeriod() {
    setCursor(
      current =>
        viewMode ===
        'MONTH'
          ? addMonths(
              current,
              1,
            )
          : addWeeks(
              current,
              1,
            ),
    );
  }

  function goToday() {
    setCursor(
      today,
    );

    setSelectedDate(
      today,
    );
  }

  function resetFilters() {
    setServiceFilter(
      'ALL',
    );

    setStatusFilter(
      'ALL',
    );

    setSourceFilter(
      'ALL',
    );

    setSearch('');
  }

  return (
    <div className="grid gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.13em] text-teal-700">
              <CalendarDays
                size={16}
              />

              Operations calendar
            </div>

            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">
              {viewMode ===
              'MONTH'
                ? format(
                    cursor,
                    'MMMM yyyy',
                  )
                : `Week of ${format(
                    startOfWeek(
                      cursor,
                      {
                        weekStartsOn:
                          1,
                      },
                    ),
                    'd MMM yyyy',
                  )}`}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Uganda time · Monday-first
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {(
                [
                  'MONTH',
                  'WEEK',
                ] as const
              ).map(
                mode => (
                  <button
                    key={
                      mode
                    }
                    type="button"
                    onClick={() =>
                      setViewMode(
                        mode,
                      )
                    }
                    className={`calendar-motion rounded-lg px-3 py-2 text-xs font-extrabold transition-[background-color,color,box-shadow] duration-200 motion-reduce:transition-none ${
                      viewMode ===
                      mode
                        ? 'bg-white text-teal-800 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {mode ===
                    'MONTH'
                      ? 'Month'
                      : 'Week'}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              onClick={
                previousPeriod
              }
              className="calendar-motion grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-[background-color,scale] duration-150 hover:bg-slate-50 active:scale-95 motion-reduce:transition-none"
              aria-label="Previous period"
            >
              <ChevronLeft
                size={18}
              />
            </button>

            <button
              type="button"
              onClick={
                goToday
              }
              className="calendar-motion min-h-10 rounded-xl border border-teal-200 bg-teal-50 px-3 text-xs font-extrabold text-teal-800 transition-[background-color,scale] duration-150 hover:bg-teal-100 active:scale-95 motion-reduce:transition-none"
            >
              Today
            </button>

            <button
              type="button"
              onClick={
                nextPeriod
              }
              className="calendar-motion grid size-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-[background-color,scale] duration-150 hover:bg-slate-50 active:scale-95 motion-reduce:transition-none"
              aria-label="Next period"
            >
              <ChevronRight
                size={18}
              />
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(220px,1fr)_repeat(3,minmax(150px,0.55fr))_auto]">
          <label className="relative">
            <span className="sr-only">
              Search calendar
            </span>

            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={
                search
              }
              onChange={
                event =>
                  setSearch(
                    event
                      .target
                      .value,
                  )
              }
              placeholder="Booking, client, caretaker…"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 outline-none transition-[border-color,box-shadow] focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
            />
          </label>

          <select
            value={
              sourceFilter
            }
            onChange={
              event =>
                setSourceFilter(
                  event
                    .target
                    .value,
                )
            }
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          >
            <option value="ALL">
              All care types
            </option>

            <option value="BOOKING">
              Bookings
            </option>

            <option value="LIVE_SESSION">
              Live sessions
            </option>

            <option value="CONTRACT_SESSION">
              Contract care
            </option>
          </select>

          <select
            value={
              serviceFilter
            }
            onChange={
              event =>
                setServiceFilter(
                  event
                    .target
                    .value,
                )
            }
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          >
            <option value="ALL">
              All services
            </option>

            {serviceOptions.map(
              service => (
                <option
                  key={
                    service
                  }
                  value={
                    service
                  }
                >
                  {pretty(
                    service,
                  )}
                </option>
              ),
            )}
          </select>

          <select
            value={
              statusFilter
            }
            onChange={
              event =>
                setStatusFilter(
                  event
                    .target
                    .value,
                )
            }
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          >
            <option value="ALL">
              All statuses
            </option>

            {statusOptions.map(
              status => (
                <option
                  key={
                    status
                  }
                  value={
                    status
                  }
                >
                  {pretty(
                    status,
                  )}
                </option>
              ),
            )}
          </select>

          <button
            type="button"
            onClick={
              resetFilters
            }
            disabled={
              activeFilters ===
              0
            }
            className="calendar-motion inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-600 transition-[background-color,opacity] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
          >
            <RotateCcw
              size={15}
            />

            Reset
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <Filter
            size={14}
          />

          {filtered.length}{' '}
          care item
          {filtered.length ===
          1
            ? ''
            : 's'}
          {activeFilters
            ? ` · ${activeFilters} active filter${activeFilters === 1 ? '' : 's'}`
            : ''}
        </div>
      </section>

      <div className="grid min-h-[690px] gap-4 2xl:grid-cols-[minmax(0,1fr)_390px]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
            {[
              'Mon',
              'Tue',
              'Wed',
              'Thu',
              'Fri',
              'Sat',
              'Sun',
            ].map(
              weekday => (
                <div
                  key={
                    weekday
                  }
                  className="px-2 py-3 text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-500"
                >
                  {weekday}
                </div>
              ),
            )}
          </div>

          <div
            key={
              `${viewMode}-${format(
                cursor,
                'yyyy-MM-dd',
              )}`
            }
            className={`animate-calendar-enter grid grid-cols-7 ${
              viewMode ===
              'MONTH'
                ? ''
                : 'min-h-[590px]'
            }`}
          >
            {visibleDays.map(
              day => {
                const key =
                  dateKey(
                    day,
                  );

                const dayEvents =
                  eventsByDate.get(
                    key,
                  ) ?? [];

                const selected =
                  isSameDay(
                    day,
                    selectedDate,
                  );

                const currentMonth =
                  isSameMonth(
                    day,
                    cursor,
                  );

                const isToday =
                  isSameDay(
                    day,
                    today,
                  );

                return (
                  <button
                    key={
                      key
                    }
                    type="button"
                    onClick={() => {
                      setSelectedDate(
                        day,
                      );

                      if (
                        viewMode ===
                        'MONTH' &&
                        !currentMonth
                      ) {
                        setCursor(
                          day,
                        );
                      }
                    }}
                    className={`calendar-motion group relative min-h-[116px] border-b border-r border-slate-100 p-2 text-left transition-[background-color,box-shadow,scale] duration-150 focus:z-10 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-teal-500 active:scale-[0.995] motion-reduce:transition-none ${
                      selected
                        ? 'z-[1] bg-teal-50/70 shadow-[inset_0_0_0_1px_rgba(13,148,136,0.35)]'
                        : 'bg-white hover:bg-slate-50/80'
                    } ${
                      !currentMonth &&
                      viewMode ===
                        'MONTH'
                        ? 'opacity-45'
                        : ''
                    }`}
                    aria-label={
                      longDate(
                        day,
                      )
                    }
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`grid size-7 place-items-center rounded-full text-xs font-extrabold ${
                          isToday
                            ? 'bg-teal-700 text-white'
                            : selected
                              ? 'text-teal-800'
                              : 'text-slate-700'
                        }`}
                      >
                        {format(
                          day,
                          'd',
                        )}
                      </span>

                      {dayEvents.length >
                      0 ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-500">
                          {
                            dayEvents.length
                          }
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2 grid gap-1">
                      {dayEvents
                        .slice(
                          0,
                          viewMode ===
                            'WEEK'
                            ? 6
                            : 3,
                        )
                        .map(
                          event => {
                            const tone =
                              statusTone(
                                event.status,
                              );

                            return (
                              <div
                                key={
                                  event.source +
                                  ':' +
                                  event.id
                                }
                                className="flex min-w-0 items-center gap-1.5 rounded-lg bg-slate-50 px-1.5 py-1 text-[10px] text-slate-600 transition-colors group-hover:bg-white"
                              >
                                <span
                                  className={`size-1.5 shrink-0 rounded-full ${tone.dot}`}
                                />

                                <span className="truncate font-bold">
                                  {timeLabel(
                                    event.scheduledStartAt,
                                  )}{' '}
                                  {
                                    event.publicCode
                                  }
                                </span>
                              </div>
                            );
                          },
                        )}

                      {dayEvents.length >
                      (
                        viewMode ===
                        'WEEK'
                          ? 6
                          : 3
                      ) ? (
                        <span className="px-1 text-[10px] font-bold text-teal-700">
                          +
                          {dayEvents.length -
                            (
                              viewMode ===
                                'WEEK'
                                ? 6
                                : 3
                            )}{' '}
                          more
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              },
            )}
          </div>
        </section>

        <aside className="animate-calendar-enter self-start overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm 2xl:sticky 2xl:top-6">
          <div className="border-b border-slate-200 bg-gradient-to-br from-teal-700 to-teal-900 p-5 text-white">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-teal-100">
              Selected day
            </p>

            <h3 className="mt-1 text-xl font-extrabold">
              {longDate(
                selectedDate,
              )}
            </h3>

            <p className="mt-1 text-sm text-teal-100">
              {selectedEvents.length}{' '}
              scheduled item
              {selectedEvents.length ===
              1
                ? ''
                : 's'}
            </p>
          </div>

          <div className="calendar-scrollbar max-h-[650px] overflow-y-auto p-3">
            {loading ? (
              <div className="grid min-h-36 place-items-center text-sm text-slate-500">
                Loading schedule…
              </div>
            ) : selectedEvents.length ===
              0 ? (
              <div className="grid min-h-36 place-items-center px-5 text-center">
                <div>
                  <CalendarDays
                    size={25}
                    className="mx-auto text-slate-300"
                  />

                  <p className="mt-3 text-sm font-bold text-slate-700">
                    No care scheduled
                  </p>

                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Choose another date or adjust the filters.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-2">
                {selectedEvents.map(
                  event => {
                    const tone =
                      statusTone(
                        event.status,
                      );

                    return (
                      <Link
                        key={
                          event.source +
                          ':' +
                          event.id
                        }
                        href={
                          event.href
                        }
                        className="calendar-motion animate-calendar-pop rounded-xl border border-slate-200 bg-white p-3 transition-[border-color,box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md motion-reduce:transition-none"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">
                              {
                                SOURCE_LABELS[
                                  event.source
                                ]
                              }
                            </p>

                            <p className="mt-1 truncate text-sm font-extrabold text-slate-900">
                              {
                                event.publicCode
                              }
                            </p>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-extrabold uppercase ring-1 ring-inset ${tone.badge}`}
                          >
                            {pretty(
                              event.status,
                            )}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-600">
                          <Clock3
                            size={14}
                          />

                          {timeLabel(
                            event.scheduledStartAt,
                          )}

                          {event.scheduledEndAt
                            ? ` – ${timeLabel(
                                event.scheduledEndAt,
                              )}`
                            : ''}
                        </div>

                        <dl className="mt-3 grid gap-1.5 text-xs">
                          {event.serviceType ? (
                            <div className="flex gap-2">
                              <dt className="w-20 shrink-0 text-slate-400">
                                Service
                              </dt>

                              <dd className="font-semibold text-slate-700">
                                {pretty(
                                  event.serviceType,
                                )}
                              </dd>
                            </div>
                          ) : null}

                          {event.clientName ? (
                            <div className="flex gap-2">
                              <dt className="w-20 shrink-0 text-slate-400">
                                Client
                              </dt>

                              <dd className="truncate font-semibold text-slate-700">
                                {
                                  event.clientName
                                }
                              </dd>
                            </div>
                          ) : null}

                          {event.caretakerName ? (
                            <div className="flex gap-2">
                              <dt className="w-20 shrink-0 text-slate-400">
                                Caretaker
                              </dt>

                              <dd className="truncate font-semibold text-slate-700">
                                {
                                  event.caretakerName
                                }
                              </dd>
                            </div>
                          ) : null}

                          {event.contractCode ? (
                            <div className="flex gap-2">
                              <dt className="w-20 shrink-0 text-slate-400">
                                Contract
                              </dt>

                              <dd className="font-semibold text-slate-700">
                                {
                                  event.contractCode
                                }
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                      </Link>
                    );
                  },
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
