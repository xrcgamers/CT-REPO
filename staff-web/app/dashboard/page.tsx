'use client';

import {
  Activity,
  BriefcaseBusiness,
  HandCoins,
  ShieldAlert,
  Stethoscope,
  Users,
} from 'lucide-react';

import {
  StaffShell,
} from '@/components/staff-shell';
import {
  DataState,
} from '@/components/data-state';
import {
  useApiData,
} from '@/components/use-api-data';
import type {
  ApiEnvelope,
} from '@/types/staff';

type Dashboard = {
  clients: number;
  caretakers: number;
  matching: number;
  activeSessions: number;
  openComplaints: number;
  criticalIncidents: number;
  activeContracts: number;
  overdueCommission: number;
  todaysBookings: number;
};

export default function DashboardPage() {
  const {
    data,
    error,
    loading,
  } = useApiData<
    ApiEnvelope<Dashboard>
  >('/staff/dashboard');

  const d = data?.data;

  return (
    <StaffShell
      title="Operations dashboard"
      subtitle="Current workload and items needing staff attention."
    >
      <DataState
        loading={loading}
        error={error}
      >
        {d && (
          <>
            <div className="metric-grid">
              <Metric
                label="Clients"
                value={d.clients}
                icon={<Users />}
              />
              <Metric
                label="Caretakers"
                value={d.caretakers}
                icon={<Stethoscope />}
              />
              <Metric
                label="Matching now"
                value={d.matching}
                icon={<Activity />}
              />
              <Metric
                label="Active sessions"
                value={d.activeSessions}
                icon={<Activity />}
              />
              <Metric
                label="Active contracts"
                value={d.activeContracts}
                icon={<BriefcaseBusiness />}
              />
              <Metric
                label="Commission overdue"
                value={d.overdueCommission}
                icon={<HandCoins />}
              />
            </div>

            <div className="split-grid">
              <section className="panel">
                <h2>Today</h2>
                <div className="big-number">
                  {d.todaysBookings}
                </div>
                <p className="muted">
                  bookings starting today or later
                </p>
              </section>

              <section className="panel attention">
                <h2>Safety attention</h2>
                <div className="attention-row">
                  <ShieldAlert size={20} />
                  <span>
                    {d.criticalIncidents}{' '}
                    high/critical incidents
                  </span>
                </div>
                <div className="attention-row">
                  <ShieldAlert size={20} />
                  <span>
                    {d.openComplaints}{' '}
                    open complaints
                  </span>
                </div>
              </section>
            </div>
          </>
        )}
      </DataState>
    </StaffShell>
  );
}

function Metric({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <section className="metric-card">
      <div className="metric-icon">{icon}</div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </section>
  );
}
