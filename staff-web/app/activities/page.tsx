'use client';

import {
  AlertCircle,
  CheckCircle2,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { DataState } from '@/components/data-state';
import { StaffShell } from '@/components/staff-shell';
import { StatusBadge } from '@/components/status-badge';
import {
  apiFetch,
  patchJson,
  postJson,
} from '@/lib/api';
import { getStaffSession } from '@/lib/auth';

type ServiceType =
  | 'BABY_CARE'
  | 'ELDERLY_CARE'
  | 'SPECIAL_NEEDS_CARE'
  | 'HOME_CARE';

type ActivityTemplate = {
  id: string;
  serviceType: ServiceType;
  title: string;
  description: string | null;
  active: boolean;
  sortOrder: number;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type FormState = {
  title: string;
  description: string;
  sortOrder: string;
};

const SERVICES: Array<{
  value: ServiceType;
  label: string;
}> = [
  { value: 'BABY_CARE', label: 'Baby Care' },
  { value: 'ELDERLY_CARE', label: 'Elderly Care' },
  { value: 'SPECIAL_NEEDS_CARE', label: 'Special Needs Care' },
  { value: 'HOME_CARE', label: 'Home Care' },
];

const emptyForm: FormState = {
  title: '',
  description: '',
  sortOrder: '0',
};

export default function ActivitiesPage() {
  const session = getStaffSession();

  const canManage =
    session?.user.role === 'ADMIN' ||
    session?.user.role === 'SUPER_ADMIN';

  const [items, setItems] =
    useState<ActivityTemplate[]>([]);
  const [serviceType, setServiceType] =
    useState<ServiceType>('BABY_CARE');
  const [loading, setLoading] =
    useState(true);
  const [submitting, setSubmitting] =
    useState(false);
  const [editing, setEditing] =
    useState<ActivityTemplate | null>(null);
  const [form, setForm] =
    useState<FormState>(emptyForm);
  const [error, setError] =
    useState('');
  const [success, setSuccess] =
    useState('');

  const currentItems = useMemo(
    () =>
      items.filter(
        (item) =>
          item.serviceType ===
          serviceType,
      ),
    [items, serviceType],
  );

  const activeCount = useMemo(
    () =>
      currentItems.filter(
        (item) => item.active,
      ).length,
    [currentItems],
  );

  const load = useCallback(
    async () => {
      if (!canManage) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');

      try {
        const response =
          await apiFetch<
            ApiEnvelope<
              ActivityTemplate[]
            >
          >(
            '/admin/activity-templates',
          );

        setItems(response.data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load service activities.',
        );
      } finally {
        setLoading(false);
      }
    },
    [canManage],
  );

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditing(null);
    setForm(emptyForm);
  }

  function startEdit(
    item: ActivityTemplate,
  ) {
    setEditing(item);
    setForm({
      title: item.title,
      description:
        item.description ?? '',
      sortOrder: String(
        item.sortOrder,
      ),
    });
    setError('');
    setSuccess('');
  }

  function validateForm() {
    if (
      form.title.trim().length < 2
    ) {
      return 'Activity title must contain at least 2 characters.';
    }

    const order =
      Number(form.sortOrder);

    if (
      !Number.isInteger(order) ||
      order < 0
    ) {
      return 'Sort order must be a non-negative whole number.';
    }

    return '';
  }

  async function save(
    event: FormEvent,
  ) {
    event.preventDefault();

    const formError =
      validateForm();

    if (
      formError ||
      submitting
    ) {
      setError(formError);
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    const payload = {
      title: form.title.trim(),
      description:
        form.description.trim() ||
        undefined,
      sortOrder: Number(
        form.sortOrder,
      ),
    };

    try {
      if (editing) {
        await patchJson<
          ApiEnvelope<ActivityTemplate>
        >(
          `/admin/activity-templates/${editing.id}`,
          payload,
        );

        setSuccess(
          'Activity updated.',
        );
      } else {
        await postJson<
          ApiEnvelope<ActivityTemplate>
        >(
          '/admin/activity-templates',
          {
            serviceType,
            ...payload,
            active: true,
          },
        );

        setSuccess(
          'Activity added.',
        );
      }

      resetForm();
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save activity.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function setActive(
    item: ActivityTemplate,
    active: boolean,
  ) {
    setError('');
    setSuccess('');

    try {
      await patchJson<
        ApiEnvelope<ActivityTemplate>
      >(
        `/admin/activity-templates/${item.id}`,
        { active },
      );

      setSuccess(
        active
          ? 'Activity activated.'
          : 'Activity deactivated. Existing bookings are unchanged.',
      );

      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update activity.',
      );
    }
  }

  if (!canManage) {
    return (
      <StaffShell
        title="Service Activities"
        subtitle="Suggested care activities shown during client booking."
      >
        <section className="panel">
          <div className="panel-heading">
            <h2>Access denied</h2>
            <ShieldCheck
              size={20}
            />
          </div>

          <p className="muted">
            Service activity configuration is restricted to Administrators.
          </p>
        </section>
      </StaffShell>
    );
  }

  return (
    <StaffShell
      title="Service Activities"
      subtitle="Manage the suggested non-medical activities clients see when creating a booking."
    >
      <div className="stack">
        {error && (
          <section
            className="panel error-panel"
            role="alert"
          >
            <div className="panel-heading">
              <strong>
                Action required
              </strong>
              <AlertCircle
                size={19}
              />
            </div>
            <p>{error}</p>
          </section>
        )}

        {success && (
          <section
            className="panel"
            role="status"
          >
            <div className="panel-heading">
              <strong>Saved</strong>
              <CheckCircle2
                size={19}
              />
            </div>
            <p>{success}</p>
          </section>
        )}

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>
                Care service
              </h2>
              <p className="muted">
                Each service has its own client-facing suggestion list.
              </p>
            </div>
            <ListChecks
              size={20}
            />
          </div>

          <div className="toolbar">
            <select
              className="activity-service-select"
              value={serviceType}
              onChange={(event) => {
                setServiceType(
                  event.target
                    .value as ServiceType,
                );
                resetForm();
              }}
            >
              {SERVICES.map(
                (service) => (
                  <option
                    key={
                      service.value
                    }
                    value={
                      service.value
                    }
                  >
                    {
                      service.label
                    }
                  </option>
                ),
              )}
            </select>

            <span className="count-pill">
              {activeCount} active
            </span>

            <span className="count-pill">
              {currentItems.length}{' '}
              total
            </span>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>
                {editing
                  ? 'Edit activity'
                  : 'Add activity'}
              </h2>
              <p className="muted">
                Keep suggestions short, clear and within normal non-medical caregiving support.
              </p>
            </div>

            {editing ? (
              <button
                type="button"
                className="icon-button"
                title="Cancel editing"
                onClick={resetForm}
              >
                <X size={19} />
              </button>
            ) : (
              <Plus size={20} />
            )}
          </div>

          <form
            className="stack"
            onSubmit={save}
          >
            <div className="activity-form-grid">
              <label className="field">
                <span>
                  Activity title
                </span>
                <input
                  value={form.title}
                  maxLength={120}
                  placeholder="e.g. Meal preparation"
                  onChange={(
                    event,
                  ) =>
                    setForm(
                      (current) => ({
                        ...current,
                        title:
                          event.target
                            .value,
                      }),
                    )
                  }
                  required
                />
              </label>

              <label className="field">
                <span>
                  Sort order
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={
                    form.sortOrder
                  }
                  onChange={(
                    event,
                  ) =>
                    setForm(
                      (current) => ({
                        ...current,
                        sortOrder:
                          event.target
                            .value,
                      }),
                    )
                  }
                />
              </label>
            </div>

            <label className="field">
              <span>
                Description
              </span>
              <textarea
                rows={3}
                maxLength={500}
                value={
                  form.description
                }
                placeholder="Optional guidance shown with this suggestion."
                onChange={(
                  event,
                ) =>
                  setForm(
                    (current) => ({
                      ...current,
                      description:
                        event.target
                          .value,
                    }),
                  )
                }
              />
            </label>

            <div className="action-row">
              <button
                type="submit"
                className="primary-button"
                disabled={
                  submitting
                }
              >
                {submitting ? (
                  <Loader2
                    size={17}
                  />
                ) : editing ? (
                  <Pencil
                    size={17}
                  />
                ) : (
                  <Plus
                    size={17}
                  />
                )}
                {' '}
                {editing
                  ? 'Save changes'
                  : 'Add activity'}
              </button>

              {editing && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={
                    resetForm
                  }
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <DataState
          loading={loading}
          error=""
        >
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>
                  {
                    SERVICES.find(
                      (service) =>
                        service.value ===
                        serviceType,
                    )?.label
                  }
                </h2>
                <p className="muted">
                  Deactivation hides an activity from new bookings without changing historical bookings.
                </p>
              </div>
            </div>

            {currentItems.length ===
            0 ? (
              <div className="activity-empty-state">
                <ListChecks
                  size={28}
                />
                <strong>
                  No activities configured
                </strong>
                <span className="muted">
                  Add the first suggested activity for this service above.
                </span>
              </div>
            ) : (
              <div className="queue-list">
                {currentItems.map(
                  (item) => (
                    <div
                      className="queue-row activity-row"
                      key={item.id}
                    >
                      <div className="activity-row-copy">
                        <div className="activity-row-title">
                          <strong>
                            {item.title}
                          </strong>
                          <StatusBadge
                            value={
                              item.active
                                ? 'ACTIVE'
                                : 'INACTIVE'
                            }
                          />
                        </div>

                        <small>
                          {item.description ||
                            'No description'}
                        </small>

                        <small>
                          Sort order:{' '}
                          {
                            item.sortOrder
                          }
                        </small>
                      </div>

                      <div className="action-row activity-row-actions">
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            startEdit(
                              item,
                            )
                          }
                        >
                          <Pencil
                            size={15}
                          />
                          {' '}Edit
                        </button>

                        <button
                          type="button"
                          className={
                            item.active
                              ? 'danger-button'
                              : 'secondary-button'
                          }
                          onClick={() =>
                            void setActive(
                              item,
                              !item.active,
                            )
                          }
                        >
                          {item.active
                            ? 'Deactivate'
                            : 'Activate'}
                        </button>
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        </DataState>
      </div>
    </StaffShell>
  );
}
