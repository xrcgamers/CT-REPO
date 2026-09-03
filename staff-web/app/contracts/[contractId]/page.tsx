'use client';

import { useParams } from 'next/navigation';

import {
  ContractActions,
} from '@/components/operations/contract-actions';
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

type ContractDetail = {
  id: string;
  publicCode?: string;
  status: string;
  serviceType: string;
  startDate?: string;
  endDate?: string;
  sessions?: unknown[];
  amendments?: unknown[];
  compensations?: unknown[];
};

export default function ContractDetailPage() {
  const params = useParams<{
    contractId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<ContractDetail>
    >(
      `/staff/contracts/${params.contractId}`,
    );

  const contract = hook.data?.data;

  return (
    <StaffShell
      title={
        contract
          ? `Contract ${
              contract.publicCode ??
              contract.id
            }`
          : 'Contract'
      }
      subtitle="Contract operations, amendments, compensation and relief."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {contract && (
          <>
            <section className="panel">
              <div className="detail-grid">
                <div className="detail-item">
                  <span>Status</span>
                  <StatusBadge
                    value={contract.status}
                  />
                </div>
                <div className="detail-item">
                  <span>Service</span>
                  <strong>
                    {contract.serviceType}
                  </strong>
                </div>
                <div className="detail-item">
                  <span>Sessions</span>
                  <strong>
                    {contract.sessions?.length ??
                      0}
                  </strong>
                </div>
              </div>
            </section>

            <section className="panel">
              <h2>Staff actions</h2>
              <ContractActions
                contractId={contract.id}
                onChanged={hook.reload}
              />
            </section>
          </>
        )}
      </DataState>
    </StaffShell>
  );
}
