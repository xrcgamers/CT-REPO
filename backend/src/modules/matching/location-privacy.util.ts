import {
  createHash,
  createHmac,
} from 'crypto';

export interface GeneralizedLocation {
  latitude: number;
  longitude: number;
}

/**
 * Returns a deterministic approximate point roughly 500-1000 metres
 * from the stored booking location.
 *
 * The same booking always receives the same generalized point so the
 * map and matching algorithm do not "jump" between requests.
 *
 * Production should configure LOCATION_GENERALIZATION_SECRET.
 * If it is missing, we still generalize deterministically rather than
 * leaking the exact location or crashing the matching flow.
 */
export function generalizeBookingLocation(
  bookingId: string,
  latitude: number,
  longitude: number,
): GeneralizedLocation {
  const secret =
    process.env.LOCATION_GENERALIZATION_SECRET?.trim();

  const digest = secret
    ? createHmac('sha256', secret)
        .update(bookingId)
        .digest()
    : createHash('sha256')
        .update(`caretake-location:${bookingId}`)
        .digest();

  const angle =
    (digest.readUInt32BE(0) /
      0xffffffff) *
    Math.PI *
    2;

  /*
   * sqrt() gives a more even distribution across the annulus area
   * rather than concentrating generated points near the inner edge.
   */
  const radiusFraction = Math.sqrt(
    digest.readUInt32BE(4) /
      0xffffffff,
  );

  const distanceMeters =
    500 + radiusFraction * 500;

  const earthRadiusMeters = 6_371_000;

  const latitudeRadians =
    (latitude * Math.PI) / 180;

  const latitudeOffsetRadians =
    (distanceMeters * Math.cos(angle)) /
    earthRadiusMeters;

  const safeLongitudeScale = Math.max(
    Math.abs(Math.cos(latitudeRadians)),
    0.000001,
  );

  const longitudeOffsetRadians =
    (distanceMeters * Math.sin(angle)) /
    (
      earthRadiusMeters *
      safeLongitudeScale
    );

  const generalizedLatitude =
    latitude +
    (latitudeOffsetRadians * 180) /
      Math.PI;

  const generalizedLongitude =
    longitude +
    (longitudeOffsetRadians * 180) /
      Math.PI;

  return {
    latitude: clamp(
      generalizedLatitude,
      -90,
      90,
    ),

    longitude:
      normalizeLongitude(
        generalizedLongitude,
      ),
  };
}

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.max(
    minimum,
    Math.min(maximum, value),
  );
}

function normalizeLongitude(
  longitude: number,
): number {
  return (
    ((longitude + 180) % 360 + 360) %
      360 -
    180
  );
}
