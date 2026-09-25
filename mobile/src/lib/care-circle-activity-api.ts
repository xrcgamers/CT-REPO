import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

import type {
  ClientBooking,
} from '@/lib/booking-api';

export async function listCareCircleBookings() {
  return authenticatedRequest<{
    success: true;
    data: ClientBooking[];
  }>(
    '/mobile/care-circle/bookings',
  );
}
