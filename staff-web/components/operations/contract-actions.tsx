'use client';

import { useState } from 'react';

import {
  postJson,
} from '@/lib/api';
import {
  ActionDialog,
} from './action-dialog';
import {
  ReasonField,
} from './reason-field';

export function ContractActions({
  contractId,
  onChanged,
}: {
  contractId: string;
  onChanged?: () => void;
}) {
  const [reason, setReason] =
    useState('');

  return (
    <div className="action-row">
      <ActionDialog
        title="Cancel contract"
        triggerLabel="Cancel contract"
        confirmLabel="Cancel"
        danger
        onConfirm={async () => {
          await postJson(
            `/staff/contracts/${contractId}/cancel`,
            { reason },
          );
          setReason('');
          onChanged?.();
        }}
      >
        <ReasonField
          value={reason}
          onChange={setReason}
        />
      </ActionDialog>

      <ActionDialog
        title="Terminate contract"
        triggerLabel="Terminate"
        confirmLabel="Terminate"
        danger
        onConfirm={async () => {
          await postJson(
            `/staff/contracts/${contractId}/terminate`,
            { reason },
          );
          setReason('');
          onChanged?.();
        }}
      >
        <ReasonField
          value={reason}
          onChange={setReason}
        />
      </ActionDialog>
    </div>
  );
}
