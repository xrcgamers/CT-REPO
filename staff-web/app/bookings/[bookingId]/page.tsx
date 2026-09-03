'use client';

import { useParams } from 'next/navigation';

import {
  BookingActions,
} from '@/components/operations/booking-actions';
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

type BookingDetail = {
  id: string;
  publicCode: string;
  status: string;
  serviceType: string;
  bookingMode: string;
  matchingPreference: string;
  requestedStartAt: string;
  requestedDurationMinutes: number;
  client?: {
    firstName?: string;
    lastName?: string;
    phone?: string;
  };
  assignments?: unknown[];
  assignmentAttempts?: unknown[];
};

export default function BookingDetailPage() {
  const params = useParams<{
    bookingId: string;
  }>();

  const hook =
    useApiData<
      ApiEnvelope<BookingDetail>
    >(
      `/staff/bookings/${params.bookingId}`,
    );

  const booking = hook.data?.data;

  return (
    <StaffShell
      title={
        booking
          ? `Booking ${booking.publicCode}`
          : 'Booking'
      }
      subtitle="Operational booking detail and staff overrides."
    >
      <DataState
        loading={hook.loading}
        error={hook.error}
      >
        {booking && (
          <>
            <section className="panel">
              <div className="detail-grid">
                <Detail
                  label="Status"
                  value={
                    <StatusBadge
                      value={booking.status}
                    />
                  }
                />
                <Detail
                  label="Service"
                  value={booking.serviceType}
                />
                <Detail
                  label="Mode"
                  value={booking.bookingMode}
                />
                <Detail
                  label="Matching"
                  value={
                    booking.matchingPreference
                  }
                />
                <Detail
                  label="Requested start"
                  value={new Date(
                    booking.requestedStartAt,
                  ).toLocaleString()}
                />
                <Detail
                  label="Duration"
                  value={`${booking.requestedDurationMinutes} minutes`}
                />
              </div>
            </section>

            <section className="panel">
              <h2>Staff actions</h2>
              <BookingActions
                bookingId={booking.id}
                onChanged={hook.reload}
              />
            </section>
          </>
        )}
      </DataState>
    </StaffShell>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
