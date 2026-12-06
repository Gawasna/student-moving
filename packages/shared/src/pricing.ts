export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface PricingConfig {
  depot: GeoPoint;
  depotLabel: string;
  freeApproachRadiusKm: number;
  approachRatePerKmVnd: number;
  transitRatePerKmVnd: number;
}

export interface RouteQuoteBreakdown {
  approachAirDistanceKm: number;
  isWithinFreeRadius: boolean;
  approachRouteDistanceKm: number | null;
  transitRouteDistanceKm: number;
  approachFee: number;
  transitFee: number;
  estimatedTotalFee: number;
}

/**
 * Default prototype Depot/Hub configuration (Thu Duc / VNU-HCM area).
 */
export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  depot: {
    latitude: 10.8700,
    longitude: 106.8030,
  },
  depotLabel: 'Trạm điều phối Thủ Đức (Depot)',
  freeApproachRadiusKm: 5,
  approachRatePerKmVnd: 10000,
  transitRatePerKmVnd: 25000,
};

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Rounds distance in km to 2 decimal places for deterministic billing and storage.
 */
export function roundDistanceKm(km: number): number {
  return Math.round(km * 100) / 100;
}

/**
 * Computes great-circle (air) distance between two GeoPoints using Haversine formula.
 */
export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));

  return roundDistanceKm(EARTH_RADIUS_KM * c);
}

/**
 * Calculates two-leg moving quote:
 * - Leg 1 (Depot -> Pickup): free if air distance <= freeApproachRadiusKm;
 *   otherwise charged on actual road distance (approachRouteKm).
 * - Leg 2 (Pickup -> Dropoff): charged on actual road distance (transitRouteKm).
 */
export function calculateDistancePricing(input: {
  pickup: GeoPoint;
  approachRouteKm?: number | null;
  transitRouteKm: number;
  config?: PricingConfig;
}): RouteQuoteBreakdown {
  const config = input.config ?? DEFAULT_PRICING_CONFIG;
  const approachAirDistanceKm = haversineDistanceKm(config.depot, input.pickup);
  const isWithinFreeRadius = approachAirDistanceKm <= config.freeApproachRadiusKm;

  const normalizedTransitKm = roundDistanceKm(Math.max(0, input.transitRouteKm));
  const normalizedApproachKm = isWithinFreeRadius
    ? null
    : input.approachRouteKm != null
      ? roundDistanceKm(Math.max(0, input.approachRouteKm))
      : null;

  const approachFee =
    !isWithinFreeRadius && normalizedApproachKm != null
      ? Math.round(normalizedApproachKm * config.approachRatePerKmVnd)
      : 0;

  const transitFee = Math.round(normalizedTransitKm * config.transitRatePerKmVnd);
  const estimatedTotalFee = approachFee + transitFee;

  return {
    approachAirDistanceKm,
    isWithinFreeRadius,
    approachRouteDistanceKm: normalizedApproachKm,
    transitRouteDistanceKm: normalizedTransitKm,
    approachFee,
    transitFee,
    estimatedTotalFee,
  };
}
