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

export function BookingActions({
  bookingId,
  onChanged,
}: {
  bookingId: string;
  onChanged?: () => void;
}) {
  const [reason, setReason] =
    useState('');
  const [caretakerId, setCaretakerId] =
    useState('');

  return (
    <div className="action-row">
      <ActionDialog
        title="Restart matching"
        triggerLabel="Restart matching"
        confirmLabel="Restart"
        onConfirm={async () => {
          await postJson(
            `/staff/bookings/${bookingId}/restart-matching`,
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
        title="Manual caretaker assignment"
        triggerLabel="Manual assign"
        confirmLabel="Assign caretaker"
        onConfirm={async () => {
          await postJson(
            `/staff/bookings/${bookingId}/manual-assign`,
            {
              caretakerId,
              reason,
            },
          );
          setCaretakerId('');
          setReason('');
          onChanged?.();
        }}
      >
        <label className="field">
          Caretaker profile ID
          <input
            required
            value={caretakerId}
            onChange={(e) =>
              setCaretakerId(
                e.target.value,
              )
            }
          />
        </label>
        <ReasonField
          value={reason}
          onChange={setReason}
        />
      </ActionDialog>

      <ActionDialog
        title="Cancel booking"
        triggerLabel="Cancel booking"
        confirmLabel="Cancel booking"
        danger
        onConfirm={async () => {
          await postJson(
            `/staff/bookings/${bookingId}/cancel`,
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
