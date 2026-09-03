'use client';

import { useState } from 'react';
import { patchJson } from '@/lib/api';
import {
  ActionDialog,
} from './action-dialog';

export function ComplaintActions({
  complaintId,
  onChanged,
}: {
  complaintId: string;
  onChanged?: () => void;
}) {
  const [status, setStatus] =
    useState('UNDER_REVIEW');
  const [resolution, setResolution] =
    useState('');

  return (
    <ActionDialog
      title="Update complaint"
      triggerLabel="Update complaint"
      confirmLabel="Save"
      onConfirm={async () => {
        await patchJson(
          `/staff/complaints/${complaintId}`,
          {
            status,
            resolution,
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
          <option value="OPEN">OPEN</option>
          <option value="UNDER_REVIEW">
            UNDER_REVIEW
          </option>
          <option value="RESOLVED">
            RESOLVED
          </option>
          <option value="CLOSED">
            CLOSED
          </option>
        </select>
      </label>

      <label className="field">
        Resolution / notes
        <textarea
          rows={4}
          value={resolution}
          onChange={(e) =>
            setResolution(
              e.target.value,
            )
          }
        />
      </label>
    </ActionDialog>
  );
}

export function IncidentActions({
  incidentId,
  onChanged,
}: {
  incidentId: string;
  onChanged?: () => void;
}) {
  const [status, setStatus] =
    useState('UNDER_REVIEW');
  const [resolution, setResolution] =
    useState('');

  return (
    <ActionDialog
      title="Update incident"
      triggerLabel="Update incident"
      confirmLabel="Save"
      onConfirm={async () => {
        await patchJson(
          `/staff/incidents/${incidentId}`,
          {
            status,
            resolution,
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
          <option value="OPEN">OPEN</option>
          <option value="UNDER_REVIEW">
            UNDER_REVIEW
          </option>
          <option value="RESOLVED">
            RESOLVED
          </option>
          <option value="CLOSED">
            CLOSED
          </option>
        </select>
      </label>

      <label className="field">
        Resolution / notes
        <textarea
          rows={4}
          value={resolution}
          onChange={(e) =>
            setResolution(
              e.target.value,
            )
          }
        />
      </label>
    </ActionDialog>
  );
}
