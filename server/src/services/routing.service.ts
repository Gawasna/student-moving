import {
  calculateDistancePricing,
  DEFAULT_PRICING_CONFIG,
  GeocodeCandidate,
  GeoPoint,
  haversineDistanceKm,
  PricingConfig,
  RoutePreviewResponse,
  roundDistanceKm,
} from '@student-moving/shared';

export interface DrivingRouteResult {
  distanceKm: number;
  geometry: [number, number][]; // [lat, lng] pairs
}

export interface RoutingProvider {
  geocodeAddress(query: string): Promise<GeocodeCandidate[]>;
  getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult>;
}

const REQUEST_TIMEOUT_MS = 5000;
const USER_AGENT = 'StudentMovingService/0.1 (edu-project)';

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function parseGeoPoint(lat: unknown, lng: unknown): GeoPoint | null {
  if (!isValidCoord(lat, lng)) return null;
  return { latitude: lat as number, longitude: lng as number };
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

async function fetchJsonWithTimeout<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Upstream map service error: HTTP ${response.status}`);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export class GoongRoutingProvider implements RoutingProvider {
  constructor(private readonly apiKey: string) {}

  async geocodeAddress(query: string): Promise<GeocodeCandidate[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const params = new URLSearchParams({
      address: trimmed,
      api_key: this.apiKey,
    });

    const data = await fetchJsonWithTimeout<{
      status?: string;
      results?: Array<{
        formatted_address?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
      }>;
    }>(`https://rsapi.goong.io/geocode?${params.toString()}`);

    return (data.results ?? [])
      .map((item) => ({
        displayName: item.formatted_address || trimmed,
        latitude: Number(item.geometry?.location?.lat),
        longitude: Number(item.geometry?.location?.lng),
      }))
      .filter((item) => isValidCoord(item.latitude, item.longitude))
      .slice(0, 5);
  }

  async getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult> {
    const params = new URLSearchParams({
      origin: `${from.latitude},${from.longitude}`,
      destination: `${to.latitude},${to.longitude}`,
      vehicle: 'car',
      api_key: this.apiKey,
    });

    const data = await fetchJsonWithTimeout<{
      routes?: Array<{
        legs?: Array<{ distance?: { value?: number } }>;
        overview_polyline?: { points?: string };
      }>;
    }>(`https://rsapi.goong.io/Direction?${params.toString()}`);

    const route = data.routes?.[0];
    const distanceMeters = route?.legs?.[0]?.distance?.value;
    const encoded = route?.overview_polyline?.points;

    if (typeof distanceMeters !== 'number' || !encoded) {
      throw new Error('Goong Direction không tìm thấy tuyến đường bộ phù hợp.');
    }

    return {
      distanceKm: roundDistanceKm(distanceMeters / 1000),
      geometry: decodePolyline(encoded),
    };
  }
}

export class OsmRoutingProvider implements RoutingProvider {
  async geocodeAddress(query: string): Promise<GeocodeCandidate[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const params = new URLSearchParams({
      q: trimmed,
      format: 'json',
      limit: '5',
      countrycodes: 'vn',
    });

    const data = await fetchJsonWithTimeout<
      Array<{ display_name: string; lat: string; lon: string }>
    >(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      'User-Agent': USER_AGENT,
    });

    return data
      .map((item) => ({
        displayName: item.display_name,
        latitude: Number(item.lat),
        longitude: Number(item.lon),
      }))
      .filter((item) => isValidCoord(item.latitude, item.longitude));
  }

  async getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult> {
    const coords = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;

    const data = await fetchJsonWithTimeout<{
      code: string;
      routes?: Array<{
        distance: number;
        geometry: { coordinates: [number, number][] };
      }>;
    }>(url, { 'User-Agent': USER_AGENT });

    if (data.code !== 'Ok' || !data.routes?.length) {
      throw new Error('Không tìm được tuyến đường bộ phù hợp giữa hai tọa độ.');
    }

    const bestRoute = data.routes[0];
    const geometry: [number, number][] = bestRoute.geometry.coordinates.map(
      ([lon, lat]) => [lat, lon]
    );

    return {
      distanceKm: roundDistanceKm(bestRoute.distance / 1000),
      geometry,
    };
  }
}

export class RoutingService {
  constructor(
    private readonly provider: RoutingProvider = createDefaultRoutingProvider(),
    private readonly config: PricingConfig = DEFAULT_PRICING_CONFIG
  ) {}

  getConfig(): PricingConfig {
    return this.config;
  }

  async geocode(query: string): Promise<GeocodeCandidate[]> {
    return this.provider.geocodeAddress(query);
  }

  async previewRouteAndQuote(
    pickup: GeoPoint,
    dropoff: GeoPoint
  ): Promise<RoutePreviewResponse> {
    const airDistKm = haversineDistanceKm(this.config.depot, pickup);
    const needsApproachRoute = airDistKm > this.config.freeApproachRadiusKm;

    const [approachRoute, transitRoute] = await Promise.all([
      needsApproachRoute
        ? this.provider.getDrivingRoute(this.config.depot, pickup)
        : Promise.resolve(null),
      this.provider.getDrivingRoute(pickup, dropoff),
    ]);

    const quote = calculateDistancePricing({
      pickup,
      approachRouteKm: approachRoute?.distanceKm ?? null,
      transitRouteKm: transitRoute.distanceKm,
      config: this.config,
    });

    return {
      quote,
      approachGeometry: approachRoute?.geometry ?? null,
      transitGeometry: transitRoute.geometry,
    };
  }

  async tryComputeQuoteForBooking(
    pickup: GeoPoint,
    dropoff: GeoPoint
  ): Promise<RoutePreviewResponse | null> {
    try {
      return await this.previewRouteAndQuote(pickup, dropoff);
    } catch {
      return null;
    }
  }
}

export function createDefaultRoutingProvider(): RoutingProvider {
  const goongKey = process.env.GOONG_API_KEY?.trim();
  if (goongKey && goongKey !== 'your_goong_rest_api_key') {
    return new GoongRoutingProvider(goongKey);
  }
  return new OsmRoutingProvider();
}

export const routingService = new RoutingService();
