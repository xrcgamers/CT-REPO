'use client';

import { useState } from 'react';

import { postJson } from '@/lib/api';
import {
  ActionDialog,
} from './action-dialog';
import {
  ReasonField,
} from './reason-field';

export function CaretakerSuspendAction({
  caretakerId,
  onChanged,
}: {
  caretakerId: string;
  onChanged?: () => void;
}) {
  const [reason, setReason] =
    useState('');

  return (
    <ActionDialog
      title="Suspend caretaker"
      triggerLabel="Suspend caretaker"
      confirmLabel="Suspend"
      danger
      onConfirm={async () => {
        await postJson(
          `/staff/caretakers/${caretakerId}/suspend`,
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
  );
}
