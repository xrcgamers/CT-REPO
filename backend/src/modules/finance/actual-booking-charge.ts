export type ActualBookingChargeSnapshot = {
  finalAmount: number;
  durationMinutes?: number | null;
  appliedHourlyRate?: number | null;
  transportAmount?: number | null;
  calculationDetails?: unknown;
};

export type ActualBookingCharge = {
  requestedMinutes: number | null;
  workedMinutes: number | null;
  estimatedTotalAmount: number;
  estimatedCareAmount: number;
  actualCareAmount: number;
  clientTransportAmount: number;
  finalAmount: number;
  minimumBookingMinutes: number;
  freeMinutes: number;
};

/**
 * Requested duration creates the estimate. Once care has started and a finish
 * point exists, ordinary hourly bookings are settled from actual elapsed care.
 *
 * Billing unit: every started minute.
 * Pricing source: the booking's immutable pricing snapshot, never today's policy.
 * Transport/subsidy: not repriced by elapsed care.
 *
 * The existing "9th hour free" ordinary-booking rule is preserved: once actual
 * care reaches 9 hours, 60 minutes are free. Minutes beyond 9 hours remain
 * billable, so an overrun does not make later time free.
 *
 * Contract/non-hourly snapshots have no hourly rate and therefore retain their
 * existing snapshot total; contract settlement remains owned by contract finance.
 */
export function calculateActualBookingCharge(
  snapshot: ActualBookingChargeSnapshot,
  actualWorkedSeconds: number | null | undefined,
): ActualBookingCharge {
  const details = (snapshot.calculationDetails ?? {}) as Record<string, unknown>;
  const requestedMinutes = finitePositiveInt(
    snapshot.durationMinutes ?? details.requestedDurationMinutes,
  );
  const estimatedTotalAmount = money(snapshot.finalAmount);
  const clientTransportAmount = money(
    details.clientTransportAmount ?? snapshot.transportAmount ?? 0,
  );
  const estimatedCareAmount = money(
    details.careAmount ?? Math.max(0, estimatedTotalAmount - clientTransportAmount),
  );

  const workedMinutes =
    actualWorkedSeconds == null
      ? null
      : Math.max(0, Math.ceil(Number(actualWorkedSeconds) / 60));

  const hourlyRate = finitePositiveNumber(
    snapshot.appliedHourlyRate ?? details.standardHourlyRate,
  );
  const minimumBookingMinutes =
    finitePositiveInt(details.minimumBookingMinutes) ?? 0;

  if (workedMinutes == null || hourlyRate == null) {
    return {
      requestedMinutes,
      workedMinutes,
      estimatedTotalAmount,
      estimatedCareAmount,
      actualCareAmount: estimatedCareAmount,
      clientTransportAmount,
      finalAmount: estimatedTotalAmount,
      minimumBookingMinutes,
      freeMinutes: 0,
    };
  }

  const freeMinutes = workedMinutes >= 9 * 60 ? 60 : 0;
  const billableMinutes = Math.max(
    minimumBookingMinutes,
    Math.max(0, workedMinutes - freeMinutes),
  );
  const actualCareAmount = money((hourlyRate * billableMinutes) / 60);

  return {
    requestedMinutes,
    workedMinutes,
    estimatedTotalAmount,
    estimatedCareAmount,
    actualCareAmount,
    clientTransportAmount,
    finalAmount: actualCareAmount + clientTransportAmount,
    minimumBookingMinutes,
    freeMinutes,
  };
}

function money(value: unknown) {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
}

function finitePositiveInt(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function finitePositiveNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}
