'use client';

import {
  FormEvent,
  ReactNode,
  useState,
} from 'react';

export function ActionDialog({
  title,
  triggerLabel,
  confirmLabel,
  danger = false,
  children,
  onConfirm,
}: {
  title: string;
  triggerLabel: string;
  confirmLabel: string;
  danger?: boolean;
  children: ReactNode;
  onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');

    try {
      await onConfirm();
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Action failed',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        className={
          danger
            ? 'danger-button'
            : 'secondary-button'
        }
        onClick={() => setOpen(true)}
      >
        {triggerLabel}
      </button>

      {open && (
        <div className="modal-backdrop">
          <form
            className="modal-card"
            onSubmit={submit}
          >
            <div className="panel-heading">
              <h2>{title}</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setOpen(false)}
              >
                ✕
              </button>
            </div>

            {children}

            {error && (
              <div className="alert error-panel">
                {error}
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>

              <button
                disabled={busy}
                className={
                  danger
                    ? 'danger-button'
                    : 'primary-button'
                }
              >
                {busy
                  ? 'Working…'
                  : confirmLabel}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
