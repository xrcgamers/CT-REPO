export const KAMPALA_TIME_ZONE =
  'Africa/Kampala';

export function kampalaDateKey(
  value:
    | string
    | Date,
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

  return `${get(
    'year',
  )}-${get(
    'month',
  )}-${get(
    'day',
  )}`;
}

export function parseDateKey(
  value: string,
) {
  const [
    year,
    month,
    day,
  ] =
    value
      .split('-')
      .map(Number);

  return {
    year,
    month,
    day,
  };
}

export function dateKeyFromParts(
  year: number,
  month: number,
  day: number,
) {
  return `${String(
    year,
  ).padStart(
    4,
    '0',
  )}-${String(
    month,
  ).padStart(
    2,
    '0',
  )}-${String(
    day,
  ).padStart(
    2,
    '0',
  )}`;
}

export function daysInMonth(
  year: number,
  month: number,
) {
  return new Date(
    Date.UTC(
      year,
      month,
      0,
    ),
  ).getUTCDate();
}

export function mondayFirstWeekday(
  year: number,
  month: number,
  day = 1,
) {
  const weekday =
    new Date(
      Date.UTC(
        year,
        month - 1,
        day,
      ),
    ).getUTCDay();

  return (
    weekday +
    6
  ) % 7;
}

export function compareDateKeys(
  a: string,
  b: string,
) {
  return a.localeCompare(
    b,
  );
}

export function addMonths(
  year: number,
  month: number,
  delta: number,
) {
  const date =
    new Date(
      Date.UTC(
        year,
        month - 1 +
          delta,
        1,
      ),
    );

  return {
    year:
      date.getUTCFullYear(),

    month:
      date.getUTCMonth() +
      1,
  };
}

export function formatCalendarMonth(
  year: number,
  month: number,
) {
  return new Intl.DateTimeFormat(
    'en-UG',
    {
      month:
        'long',

      year:
        'numeric',

      timeZone:
        'UTC',
    },
  ).format(
    new Date(
      Date.UTC(
        year,
        month - 1,
        1,
      ),
    ),
  );
}

export function formatDateKeyLong(
  key: string,
) {
  const {
    year,
    month,
    day,
  } =
    parseDateKey(
      key,
    );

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

      timeZone:
        'UTC',
    },
  ).format(
    new Date(
      Date.UTC(
        year,
        month - 1,
        day,
      ),
    ),
  );
}

export function createUgandaInstant(
  dateKey: string,
  time: string,
) {
  return new Date(
    `${dateKey}T${time}:00+03:00`,
  );
}

export function formatUgandaTime(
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


export function kampalaTimeKey(
  value:
    | string
    | Date,
) {
  const date =
    typeof value ===
    'string'
      ? new Date(value)
      : value;

  const parts =
    new Intl.DateTimeFormat(
      'en-GB',
      {
        timeZone:
          KAMPALA_TIME_ZONE,

        hour:
          '2-digit',

        minute:
          '2-digit',

        hourCycle:
          'h23',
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

  return `${get(
    'hour',
  )}:${get(
    'minute',
  )}`;
}
