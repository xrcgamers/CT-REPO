import { ApiError } from '@/lib/api';

type ErrorBody = {
  code?: unknown;
  message?: unknown;
  START_PIN_ALREADY_ACTIVE:
    'A verification code is already active. Use the code already shown.',
  START_PIN_CLIENT_ONLY:
    'Only the client can request the session verification code.',
  CARETAKER_NOT_ARRIVED:
    'The verification code is available after the caretaker confirms arrival.',
  START_PIN_NOT_ISSUED:
    'The client has not generated a verification code yet. Ask the client to show the code.',
  START_PIN_ALREADY_USED:
    'This verification code has already been used.',
  START_PIN_EXPIRED:
    'This verification code has expired. Ask the client to generate a new code.',
  START_PIN_INCORRECT:
    'That verification code is incorrect. Check the 4-digit code with the client and try again.',
  START_PIN_ATTEMPTS_EXCEEDED:
    'Too many incorrect verification attempts. Please wait 5 minutes before trying again.',
  START_PIN_NOT_AVAILABLE:
    'The verification code can only be used after arrival and before the session starts.',
  COMPLETED_ACTIVITY_IMMUTABLE:
    'A completed activity cannot be removed from the session record.',
  ACTIVITY_ALREADY_EXISTS:
    'This activity is already on the active session checklist.',
  ACTIVITY_NOT_STARTABLE:
    'This activity cannot be started in its current state.',
  COMPLETION_BLOCKED_BY_REPORTED_PROBLEM:
    'Completion is paused while the reported problem is being reviewed. Payment cannot be completed until it is resolved.',
  COMPLETION_NOT_AVAILABLE:
    'Completion can only be requested while the care session is in progress.',
  PHYSICAL_PAYMENT_AMOUNT_MISMATCH:
    'Please confirm the full booking amount shown for this session.',
  QUOTE_NOT_AVAILABLE:
    'The protected booking price is not available. Please retry the search.',
  CANCELLATION_REASON_REQUIRED:
    'Please enter a cancellation reason of at least 3 characters.',
  CLIENT_CANCELLATION_LOCKED:
    'This booking can no longer be cancelled because a caretaker has already been matched. Please contact CareTake support if you need help.',
  WITHDRAWAL_REASON_REQUIRED:
    'Please enter a reason of at least 3 characters before withdrawing from this booking.',
  CARETAKER_WITHDRAWAL_LOCKED:
    'You can no longer withdraw from this booking because the client verification code has already been confirmed. Use Report Problem if you need help during the active session.',
  ACTIVITY_REPORT_INCOMPLETE:
    'Complete each care activity or mark it as unable to be completed before requesting session completion.',
  SCHEDULE_EDIT_LOCKED:
    'This scheduled booking can no longer be edited because caretaker matching has already started.',
  QUOTE_EDIT_LOCKED:
    'This booking can no longer be edited because its price has already been confirmed or a caretaker has been matched.',
  PAYMENT_EMAIL_REQUIRED:
    'Enter an email address for the Mobile Money payment receipt.',
  PAYMENT_PHONE_REQUIRED:
    'Add and verify your phone number before paying CareTake fees.',
  START_PIN_RECOVERY_UNAVAILABLE:
    'The active verification code cannot be recovered. Wait for it to expire, then generate a new code.',
  CONTRACT_DAY_COUNT_INVALID:
    'Choose exactly the required number of care days for this contract.',
  CONTRACT_DAYS_DUPLICATED:
    'Choose each care day only once.',
  CONTRACT_DATE_RANGE_INVALID:
    'Choose an end date after the contract start date.',
  CONTRACT_DAILY_TIME_INVALID:
    'Choose an end time after the start time for each care day.',
  CONTRACT_PRICING_NOT_AVAILABLE:
    'Contract pricing is temporarily unavailable. Please try again later.',
  CONTRACT_REVIEW_LOCKED:
    'This contract request has already been reviewed.',
  CONTRACT_EDIT_REQUIRES_REVIEW:
    'This active contract cannot be changed directly. Submit a change request for CareTake review.',
  CONTRACT_AMENDMENT_NOT_AVAILABLE:
    'Changes can only be requested for an active contract.',
  CONTRACT_AMENDMENT_ALREADY_PENDING:
    'A contract change is already waiting for CareTake review.',
  CONTRACT_CANCELLATION_REASON_REQUIRED:
    'Enter a reason before cancelling this contract.',
  CONTRACT_FREQUENCY_CHANGE_REQUIRES_NEW_REQUEST:
    'Changing between a 3-day and 5-day contract requires a new contract request so the correct weekly price can be applied.',
  PHONE_NOT_VERIFIED:
    'Verify your registered phone number before changing your password.',
  OTP_INVALID:
    'That security code is not correct. Check the code and try again.',
  OTP_EXPIRED:
    'That security code has expired. Request a new code and try again.',
  OTP_TOO_MANY_ATTEMPTS:
    'Too many incorrect codes were entered. Request a new code before trying again.',
  PASSWORD_CHANGE_TOKEN_EXPIRED:
    'Your password-change verification has expired. Request a new security code and try again.',
};

const COPY: Record<string, string> = {
  CARETAKER_CALL_NOT_AVAILABLE:
    'Calling is available only while this care session is active.',
  CARETAKER_PHONE_NOT_AVAILABLE:
    'The caretaker’s phone number is not available right now. Please try again shortly.',

  BOOKING_ALREADY_ASSIGNED:
    'This booking has already been assigned to another caretaker.',
  OFFER_EXPIRED:
    'This offer has expired. Please return to your available requests.',
  OFFER_NOT_AVAILABLE:
    'This offer is no longer available.',
  MATCHING_CYCLE_EXPIRED:
    'We could not find an available caretaker in this search. You can retry the search, schedule for another time, or cancel the booking.',
  NO_ELIGIBLE_CARETAKERS:
    'We could not find an available caretaker within 15 km. You can retry the search or schedule for another time.',
  QUOTE_EXPIRED:
    'This price quote has expired. Please retry the search to get an updated price.',
  PRICE_CHANGED:
    'The price has changed because the next available caretaker is farther away. Review the updated price before continuing.',
  BOOKING_NOT_MATCHABLE:
    'This booking can no longer be matched with a caretaker.',
  SCHEDULE_CONFLICT:
    'You already have another care session scheduled for this time.',
  START_TIME_TOO_SOON:
    'Please choose a start time at least 2 hours from now.',
  START_TIME_TOO_LATE_SOON:
    'For “Soon”, please choose a start time within the next 7 days.',
  START_TIME_TOO_LATE_SCHEDULED:
    'Please choose a date within the next 90 days.',
  DURATION_OUT_OF_RANGE:
    'Please choose a session duration between 1 and 9 hours.',
  LOCATION_REQUIRED:
    'Please confirm the care location before continuing.',
  ACTIVITIES_REQUIRED:
    'Please select at least one care activity before continuing.',
};

export function getApiErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code) {
    return error.code;
  }

  const body =
    error.details as
      ErrorBody | undefined;

  return typeof body?.code ===
    'string'
    ? body.code
    : null;
}

function looksTechnical(
  value: string,
) {
  const text =
    value.toLowerCase();

  return [
    'prisma',
    'exception',
    'stack',
    'sql',
    'constraint',
    'invalid invocation',
    'cannot read properties',
    'undefined is not',
    'internal server',
    'nestjs',
    'axios',
    'fetch failed',
    'econnrefused',
    'syntaxerror',
    'typeerror',
  ].some(
    part =>
      text.includes(
        part,
      ),
  );
}

export function getUserErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (error instanceof ApiError) {
    const body =
      error.details as
        ErrorBody | undefined;

    const code =
      error.code ??
      (typeof body?.code ===
        'string'
        ? body.code
        : null);
    if (code && COPY[code]) return COPY[code];

    if (error.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }

    if (Array.isArray(body?.message)) {
      const first = body?.message.find(
        (item): item is string => typeof item === 'string' && Boolean(item.trim()),
      );
      if (first) return first.trim();
    }

    if (
      typeof body?.message === 'string' &&
      body.message.trim()
    ) {
      const message =
        body.message.trim();

      if (
        !looksTechnical(
          message,
        )
      ) {
        return message;
      }
    }

    if (error.status === 0) {
      return 'Could not reach CareTake. Check your internet connection and try again.';
    }
  }

  return fallback;
}
