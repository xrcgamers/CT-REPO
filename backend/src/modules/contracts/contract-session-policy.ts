import {
  ContractSessionStatus,
} from '@prisma/client';

export const CLIENT_CONTRACT_SESSION_CANCELLATION_HOURS =
  5;

export const CLIENT_CONTRACT_SESSION_CANCELLATION_MS =
  CLIENT_CONTRACT_SESSION_CANCELLATION_HOURS *
  60 *
  60 *
  1000;

export const CONTRACT_SESSION_CANCELLATION_LOCKED_CODE =
  'CONTRACT_SESSION_CANCELLATION_LOCKED';

export const CONTRACT_SESSION_CANCELLATION_LOCKED_MESSAGE =
  'This contract session can no longer be removed because care starts in less than 5 hours.';

const NON_CLIENT_CANCELLABLE_STATUSES:
  ContractSessionStatus[] = [
  ContractSessionStatus.CANCELLED_BY_CLIENT,
  ContractSessionStatus.SERVICE_FAILURE,
  ContractSessionStatus.COMPLETED,
];

export function contractSessionCancellationCutoffAt(
  scheduledStartAt: Date,
): Date {
  return new Date(
    scheduledStartAt.getTime() -
      CLIENT_CONTRACT_SESSION_CANCELLATION_MS,
  );
}

export function canClientCancelContractSession(
  session: {
    status: ContractSessionStatus;
    scheduledStartAt: Date;
  },
  now = new Date(),
): boolean {
  if (
    NON_CLIENT_CANCELLABLE_STATUSES.includes(
      session.status,
    )
  ) {
    return false;
  }

  const cutoffAt =
    contractSessionCancellationCutoffAt(
      session.scheduledStartAt,
    );

  /*
   * Exact 5-hour boundary is allowed.
   *
   * Example:
   *
   * care starts: 15:00
   * cutoff:      10:00
   *
   * 09:59 -> allowed
   * 10:00 -> allowed
   * 10:01 -> locked
   */
  return (
    now.getTime() <=
    cutoffAt.getTime()
  );
}

export function contractSessionClientControls(
  session: {
    status: ContractSessionStatus;
    scheduledStartAt: Date;
  },
  now = new Date(),
) {
  const cancellationCutoffAt =
    contractSessionCancellationCutoffAt(
      session.scheduledStartAt,
    );

  const canClientCancel =
    canClientCancelContractSession(
      session,
      now,
    );

  return {
    canClientCancel,

    cancellationCutoffAt:
      cancellationCutoffAt.toISOString(),

    cancellationLockedReason:
      canClientCancel
        ? null
        : CONTRACT_SESSION_CANCELLATION_LOCKED_MESSAGE,
  };
}