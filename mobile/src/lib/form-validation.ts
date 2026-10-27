export type FieldErrors =
  Record<
    string,
    string
  >;

export function required(
  value:
    string |
    null |
    undefined,

  label:
    string,
) {
  return value?.trim()
    ? ''
    : `${label} is required.`;
}

export function minText(
  value:
    string,

  label:
    string,

  min =
    2,
) {
  const clean =
    value.trim();

  if (!clean) {
    return `${label} is required.`;
  }

  if (
    clean.length <
    min
  ) {
    return `${label} must be at least ${min} characters.`;
  }

  return '';
}

export function optionalMax(
  value:
    string,

  label:
    string,

  max:
    number,
) {
  return value
    .trim()
    .length >
    max
    ? `${label} must be ${max} characters or fewer.`
    : '';
}

export function isoDate(
  value:
    string,

  label =
    'Date',
) {
  const clean =
    value.trim();

  if (!clean) {
    return `${label} is required.`;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      clean,
    )
  ) {
    return `Enter ${label.toLowerCase()} as YYYY-MM-DD.`;
  }

  const date =
    new Date(
      `${clean}T00:00:00Z`,
    );

  return Number.isNaN(
    date.getTime(),
  )
    ? `Enter a valid ${label.toLowerCase()}.`
    : '';
}

export function hhmm(
  value:
    string,

  label:
    string,
) {
  const clean =
    value.trim();

  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(
      clean,
    )
  ) {
    return `Enter ${label.toLowerCase()} as HH:MM.`;
  }

  return '';
}

export function ugandaPhone(
  value:
    string,
) {
  const clean =
    value.replace(
      /[\s()-]/g,
      '',
    );

  if (
    /^07\d{8}$/.test(
      clean,
    ) ||
    /^\+2567\d{8}$/.test(
      clean,
    ) ||
    /^2567\d{8}$/.test(
      clean,
    )
  ) {
    return '';
  }

  return 'Use a Ugandan number such as 07XXXXXXXX or +2567XXXXXXXX.';
}

export function email(
  value:
    string,
) {
  const clean =
    value.trim();

  if (!clean) {
    return 'Email address is required.';
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    clean,
  )
    ? ''
    : 'Enter a valid email address.';
}

export function firstError(
  errors:
    FieldErrors,
) {
  return (
    Object.values(
      errors,
    )
      .find(Boolean) ??
    ''
  );
}
