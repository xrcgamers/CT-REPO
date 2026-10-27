'use client';

import {
  useState,
} from 'react';

import {
  postJson,
} from '@/lib/api';

import {
  ActionDialog,
} from './action-dialog';

import {
  ReasonField,
} from './reason-field';

const CLOSED =
  new Set([
    'COMPLETED',
    'CANCELLED',
    'TERMINATED',
  ]);

export function ContractActions({
  contractId,
  status,
  onChanged,
}: {
  contractId: string;
  status: string;
  onChanged?: () => void;
}) {
  const [
    reason,
    setReason,
  ] =
    useState('');

  const canCancel =
    !CLOSED.has(
      status,
    );

  const canTerminate =
    status ===
      'ACTIVE' ||
    status ===
      'PAUSED';

  if (
    !canCancel &&
    !canTerminate
  ) {
    return (
      <p className="muted">
        This contract is closed.
        No lifecycle actions are available.
      </p>
    );
  }

  return (
    <div className="action-row">
      {canCancel ? (
        <ActionDialog
          title="Cancel contract"
          triggerLabel="Cancel contract"
          confirmLabel="Cancel"
          danger
          onConfirm={async () => {
            await postJson(
              `/staff/contracts/${contractId}/cancel`,
              {
                reason,
              },
            );

            setReason('');

            onChanged?.();
          }}
        >
          <ReasonField
            value={
              reason
            }
            onChange={
              setReason
            }
          />
        </ActionDialog>
      ) : null}

      {canTerminate ? (
        <ActionDialog
          title="Terminate active contract"
          triggerLabel="Terminate"
          confirmLabel="Terminate"
          danger
          onConfirm={async () => {
            await postJson(
              `/staff/contracts/${contractId}/terminate`,
              {
                reason,
              },
            );

            setReason('');

            onChanged?.();
          }}
        >
          <ReasonField
            value={
              reason
            }
            onChange={
              setReason
            }
          />
        </ActionDialog>
      ) : null}
    </div>
  );
}
