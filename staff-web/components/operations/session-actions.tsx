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

export function SessionActions({
  sessionId,
  onChanged,
}: {
  sessionId: string;
  onChanged?: () => void;
}) {
  const [reason, setReason] =
    useState('');

  return (
    <div className="action-row">
      <ActionDialog
        title="Staff start override"
        triggerLabel="Start override"
        confirmLabel="Start session"
        onConfirm={async () => {
          await postJson(
            `/staff/sessions/${sessionId}/start-override`,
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
        title="Staff completion override"
        triggerLabel="Complete override"
        confirmLabel="Complete session"
        danger
        onConfirm={async () => {
          await postJson(
            `/staff/sessions/${sessionId}/complete-override`,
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
