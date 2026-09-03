'use client';

import {
  DataState,
} from '@/components/data-state';
import {
  StaffShell,
} from '@/components/staff-shell';
import {
  StatusBadge,
} from '@/components/status-badge';
import {
  useApiData,
} from '@/components/use-api-data';
import type {
  ApiEnvelope,
} from '@/types/staff';

type FinanceQueue = {
  disputes: Array<{
    id: string;
    status: string;
    declaredAmount: number;
    confirmedReceivedAmount: number;
    currency?: string;
  }>;
  overdueCommission: Array<{
    id: string;
    status: string;
    amountDue: number;
    amountPaid: number;
    currency: string;
    dueAt: string;
  }>;
  pendingTransactions: Array<{
    id: string;
    status: string;
    amount: number;
    currency: string;
    providerReference?: string;
  }>;
};

export default function FinancePage() {
  const { data, loading, error } =
    useApiData<
      ApiEnvelope<FinanceQueue>
    >('/staff/finance');

  const queue = data?.data;

  return (
    <StaffShell
      title="Finance"
      subtitle="Exceptions only: disputed physical payments, overdue commission and transactions awaiting verification."
    >
      <DataState
        loading={loading}
        error={error}
      >
        {queue && (
          <div className="stack">
            <FinancePanel
              title="Physical payment disputes"
              rows={queue.disputes}
            />
            <FinancePanel
              title="Overdue/disputed commission"
              rows={queue.overdueCommission}
            />
            <FinancePanel
              title="Pending transaction verification"
              rows={queue.pendingTransactions}
            />
          </div>
        )}
      </DataState>
    </StaffShell>
  );
}

function FinancePanel({
  title,
  rows,
}: {
  title: string;
  rows: Array<Record<string, unknown>>;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>{title}</h2>
        <span className="count-pill">
          {rows.length}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="muted">
          No items in this queue.
        </p>
      ) : (
        <div className="queue-list">
          {rows.map((row) => (
            <div
              className="queue-row"
              key={String(row.id)}
            >
              <code>{String(row.id)}</code>
              <StatusBadge
                value={String(row.status)}
              />
              {'amountDue' in row && (
                <strong>
                  {String(row.currency)}{' '}
                  {Number(
                    row.amountDue,
                  ).toLocaleString()}
                </strong>
              )}
              {'declaredAmount' in row && (
                <strong>
                  UGX{' '}
                  {Number(
                    row.declaredAmount,
                  ).toLocaleString()}
                </strong>
              )}
              {'amount' in row && (
                <strong>
                  {String(row.currency)}{' '}
                  {Number(
                    row.amount,
                  ).toLocaleString()}
                </strong>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
