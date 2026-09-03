import type { ReactNode } from 'react';

export function DataState({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean;
  error?: string;
  empty?: boolean;
  children: ReactNode;
}) {
  if (loading) {
    return <div className="panel muted">Loading…</div>;
  }

  if (error) {
    return (
      <div className="panel error-panel">
        {error}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="panel muted">
        No records found.
      </div>
    );
  }

  return <>{children}</>;
}
