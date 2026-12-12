export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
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
 * Bounding box covering Da Nang City districts (Hai Chau, Thanh Khe, Son Tra,
 * Ngu Hanh Son, Lien Chieu, Cam Le, Hoa Vang).
 */
export const DANANG_BOUNDS: GeoBounds = {
  minLat: 15.91,
  maxLat: 16.22,
  minLng: 107.82,
  maxLng: 108.35,
};

/**
 * Default prototype Depot/Hub configuration (Phan Dang Luu / Hai Chau - Cam Le, Da Nang).
 */
export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  depot: {
    latitude: 16.032615,
    longitude: 108.210875,
  },
  depotLabel: 'Trạm điều phối Đà Nẵng (Depot)',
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
 * Checks whether a GeoPoint falls inside Da Nang service area bounds.
 */
export function isWithinDaNangBounds(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= DANANG_BOUNDS.minLat &&
    point.latitude <= DANANG_BOUNDS.maxLat &&
    point.longitude >= DANANG_BOUNDS.minLng &&
    point.longitude <= DANANG_BOUNDS.maxLng
  );
}

const OTHER_PROVINCE_PATTERNS: RegExp[] = [
  /\b(tp\.?\s*hcm|hcm|hồ\s*chí\s*minh|ho\s*chi\s*minh|sài\s*gòn|sai\s*gon|thủ\s*đức|thu\s*duc)\b/i,
  /\b(hà\s*nội|ha\s*noi)\b/i,
  /\b(hải\s*phòng|hai\s*phong|cần\s*thơ|can\s*tho|bình\s*dương|binh\s*duong|đồng\s*nai|dong\s*nai)\b/i,
  /\b(quảng\s*nam|quang\s*nam|hội\s*an|hoi\s*an|tam\s*kỳ|tam\s*ky|huế|hue|thừa\s*thiên\s*huế)\b/i,
];

/**
 * Rejects text addresses explicitly referencing provinces/cities outside Da Nang.
 */
export function isLikelyOutsideDaNangAddress(address: string): boolean {
  const normalized = address.trim();
  if (!normalized) return false;
  if (/đà\s*nẵng|da\s*nang/i.test(normalized)) {
    return false;
  }
  return OTHER_PROVINCE_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Decodes Google/Goong encoded polyline string into [lat, lng] pairs.
 */
export function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([lat / 1e5, lng / 1e5]);
  }

  return points;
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
