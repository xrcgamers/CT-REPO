export type FieldErrors =
  Record<string, string>;

export type ApiErrorBody = {
  code?: unknown;
  message?: unknown;
  fieldErrors?: unknown;
  requestId?: unknown;
};

export type ApiErrorCategory =
  | 'network'
  | 'authentication'
  | 'authorization'
  | 'validation'
  | 'conflict'
  | 'rate_limit'
  | 'business'
  | 'server'
  | 'unknown';

function readFieldErrors(
  value: unknown,
): FieldErrors | undefined {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return undefined;
  }

  const result: FieldErrors = {};

  for (const [key, raw] of Object.entries(value)) {
    if (
      typeof raw === 'string' &&
      raw.trim()
    ) {
      result[key] = raw.trim();
    }
  }

  return Object.keys(result).length
    ? result
    : undefined;
}

function categoryForStatus(
  status: number,
  code?: string,
): ApiErrorCategory {
  if (status === 0) return 'network';
  if (status === 401) return 'authentication';
  if (status === 403) return 'authorization';
  if (status === 400 || status === 422) {
    return 'validation';
  }
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'server';

  if (code) return 'business';

  return 'unknown';
}

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;
  readonly code?: string;
  readonly fieldErrors?: FieldErrors;
  readonly requestId?: string;
  readonly category: ApiErrorCategory;

  constructor(
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;

    const body =
      details &&
      typeof details === 'object'
        ? details as ApiErrorBody
        : undefined;

    this.code =
      typeof body?.code === 'string'
        ? body.code
        : undefined;

    this.requestId =
      typeof body?.requestId === 'string'
        ? body.requestId
        : undefined;

    this.fieldErrors =
      readFieldErrors(
        body?.fieldErrors,
      );

    this.category =
      categoryForStatus(
        status,
        this.code,
      );
  }
}

export function isApiError(
  error: unknown,
): error is ApiError {
  return error instanceof ApiError;
}
