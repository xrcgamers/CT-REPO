'use client';

import {
  useMemo,
  useState,
} from 'react';

import {
  patchJson,
} from '@/lib/api';
import {
  StatusBadge,
} from '@/components/status-badge';

const SERVICE_TYPES = [
  {
    value: 'BABY_CARE',
    label: 'Baby Care',
  },
  {
    value: 'ELDERLY_CARE',
    label: 'Elderly Care',
  },
  {
    value: 'SPECIAL_NEEDS_CARE',
    label: 'Special Needs Care',
  },
  {
    value: 'HOME_CARE',
    label: 'Home Care',
  },
] as const;

type ServiceType =
  (typeof SERVICE_TYPES)[number]['value'];

type CaretakerService = {
  id: string;
  serviceType: string;
  active: boolean;
  notes?: string | null;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

export function CaretakerServiceEditor({
  caretakerId,
  services,
  onChanged,
}: {
  caretakerId: string;
  services: CaretakerService[];
  onChanged: () => void | Promise<void>;
}) {
  const [busyService, setBusyService] =
    useState<ServiceType | null>(
      null,
    );
  const [error, setError] =
    useState('');

  const byType =
    useMemo(
      () =>
        new Map(
          services.map(
            (service) => [
              service.serviceType,
              service,
            ],
          ),
        ),
      [services],
    );

  async function setActive(
    serviceType: ServiceType,
    active: boolean,
  ) {
    setBusyService(serviceType);
    setError('');

    try {
      await patchJson<
        ApiEnvelope<CaretakerService>
      >(
        `/staff/caretakers/${caretakerId}/services/${serviceType}`,
        {
          active,
        },
      );

      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not update Caretaker service',
      );
    } finally {
      setBusyService(null);
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2
            style={{
              marginBottom: 4,
            }}
          >
            Approved services
          </h2>

          <p
            className="muted"
            style={{
              margin: 0,
            }}
          >
            Only active services can
            receive matching offers.
            Activating a service requires
            all documents required for
            that service to be valid.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            marginBottom: 14,
          }}
        >
          <strong>
            Could not save service
          </strong>
          <div className="muted">
            {error}
          </div>
        </div>
      )}

      <div className="queue-list">
        {SERVICE_TYPES.map(
          ({
            value,
            label,
          }) => {
            const existing =
              byType.get(value);

            const active =
              existing?.active ??
              false;

            const busy =
              busyService ===
              value;

            return (
              <div
                className="queue-row"
                key={value}
              >
                <div>
                  <strong>
                    {label}
                  </strong>

                  <div className="muted">
                    {value}
                  </div>
                </div>

                <StatusBadge
                  value={
                    active
                      ? 'ACTIVE'
                      : existing
                        ? 'INACTIVE'
                        : 'NOT_APPROVED'
                  }
                />

                <button
                  type="button"
                  className={
                    active
                      ? 'button'
                      : 'primary-button'
                  }
                  disabled={
                    busyService !==
                    null
                  }
                  onClick={() =>
                    void setActive(
                      value,
                      !active,
                    )
                  }
                >
                  {busy
                    ? 'Saving...'
                    : active
                      ? 'Deactivate'
                      : existing
                        ? 'Reactivate'
                        : 'Approve'}
                </button>
              </div>
            );
          },
        )}
      </div>
    </section>
  );
}
