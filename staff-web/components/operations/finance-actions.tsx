'use client';

import { useState } from 'react';

import { patchJson } from '@/lib/api';
import {
  ActionDialog,
} from './action-dialog';
import {
  ReasonField,
} from './reason-field';

export function PaymentDisputeAction({
  paymentId,
  onChanged,
}: {
  paymentId: string;
  onChanged?: () => void;
}) {
  const [status, setStatus] =
    useState('CONFIRMED_RECEIVED');
  const [amount, setAmount] =
    useState('');
  const [reason, setReason] =
    useState('');

  return (
    <ActionDialog
      title="Resolve physical payment dispute"
      triggerLabel="Resolve"
      confirmLabel="Save resolution"
      onConfirm={async () => {
        await patchJson(
          `/staff/finance/physical-payments/${paymentId}/resolve-dispute`,
          {
            status,
            confirmedReceivedAmount:
              amount === ''
                ? undefined
                : Number(amount),
            reason,
          },
        );
        onChanged?.();
      }}
    >
      <label className="field">
        Status
        <select
          value={status}
          onChange={(e) =>
            setStatus(e.target.value)
          }
        >
          <option value="CONFIRMED_RECEIVED">
            CONFIRMED_RECEIVED
          </option>
          <option value="PARTIALLY_CONFIRMED">
            PARTIALLY_CONFIRMED
          </option>
          <option value="DISPUTED">
            DISPUTED
          </option>
          <option value="CANCELLED">
            CANCELLED
          </option>
        </select>
      </label>

      <label className="field">
        Confirmed received amount
        <input
          type="number"
          min="0"
          value={amount}
          onChange={(e) =>
            setAmount(e.target.value)
          }
        />
      </label>

      <ReasonField
        value={reason}
        onChange={setReason}
      />
    </ActionDialog>
  );
}

export function CommissionAction({
  obligationId,
  onChanged,
}: {
  obligationId: string;
  onChanged?: () => void;
}) {
  const [status, setStatus] =
    useState('DISPUTED');
  const [reason, setReason] =
    useState('');

  return (
    <ActionDialog
      title="Update commission obligation"
      triggerLabel="Update"
      confirmLabel="Save"
      onConfirm={async () => {
        await patchJson(
          `/staff/finance/commission-obligations/${obligationId}/status`,
          {
            status,
            reason,
          },
        );
        onChanged?.();
      }}
    >
      <label className="field">
        Status
        <select
          value={status}
          onChange={(e) =>
            setStatus(e.target.value)
          }
        >
          <option value="DUE">DUE</option>
          <option value="OVERDUE">
            OVERDUE
          </option>
          <option value="DISPUTED">
            DISPUTED
          </option>
          <option value="WAIVED">
            WAIVED
          </option>
        </select>
      </label>

      <ReasonField
        value={reason}
        onChange={setReason}
      />
    </ActionDialog>
  );
}
