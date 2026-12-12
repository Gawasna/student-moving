import {
  calculateDistancePricing,
  decodePolyline,
  DEFAULT_PRICING_CONFIG,
  DirectionsResponse,
  GeocodeCandidate,
  GeoPoint,
  haversineDistanceKm,
  isLikelyOutsideDaNangAddress,
  isWithinDaNangBounds,
  PricingConfig,
  RouteAlternative,
  RoutePreviewResponse,
  roundDistanceKm,
} from '@student-moving/shared';

export interface DrivingRouteResult {
  distanceKm: number;
  durationSeconds?: number;
  summary?: string;
  geometry: [number, number][]; // [lat, lng] pairs
  encodedPolyline?: string;
}

export interface RoutingProvider {
  geocodeAddress(query: string): Promise<GeocodeCandidate[]>;
  getPlaceDetail?(placeId: string): Promise<GeocodeCandidate>;
  reverseGeocode?(point: GeoPoint): Promise<string | null>;
  getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult>;
  getDrivingRoutes?(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult[]>;
}

export class OutOfServiceAreaError extends Error {
  constructor(message = 'Địa điểm nằm ngoài khu vực phục vụ (TP. Đà Nẵng).') {
    super(message);
    this.name = 'OutOfServiceAreaError';
  }
}

export class DailyQuotaExceededError extends Error {
  constructor(
    message = 'Đã đạt ngưỡng an toàn API bản đồ trong ngày. Vui lòng nhập địa chỉ chữ để điều phối viên xử lý.'
  ) {
    super(message);
    this.name = 'DailyQuotaExceededError';
  }
}

const REQUEST_TIMEOUT_MS = 5000;
const USER_AGENT = 'StudentMovingService/0.1 (edu-project)';

export function computeRouteDurationMinutes(route: {
  distanceKm: number;
  durationSeconds?: number;
}): number {
  if (route.distanceKm === 0) return 0;
  if (route.durationSeconds != null) {
    return Math.max(1, Math.round(route.durationSeconds / 60));
  }
  return Math.max(1, Math.round((route.distanceKm / 25) * 60));
}
const DEFAULT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_GEOCODE_CACHE = 500;
const DEFAULT_MAX_ROUTE_CACHE = 1000;
const DEFAULT_DAILY_QUOTA_GUARD = 950;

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

function roundCoordKey(n: number): string {
  return n.toFixed(5);
}

function makeRouteCacheKey(from: GeoPoint, to: GeoPoint): string {
  return `${roundCoordKey(from.latitude)},${roundCoordKey(from.longitude)}->${roundCoordKey(to.latitude)},${roundCoordKey(to.longitude)}`;
}

function makeGeocodeCacheKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function fetchJsonWithTimeout<T>(
  url: string,
  headers: Record<string, string> = {}
): Promise<T> {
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
      input: trimmed,
      location: `${DEFAULT_PRICING_CONFIG.depot.latitude},${DEFAULT_PRICING_CONFIG.depot.longitude}`,
      radius: '30',
      limit: '6',
      api_key: this.apiKey,
    });

    const data = await fetchJsonWithTimeout<{
      status?: string;
      predictions?: Array<{
        description?: string;
        place_id?: string;
      }>;
    }>(`https://rsapi.goong.io/place/autocomplete?${params.toString()}`);

    return (data.predictions ?? [])
      .filter((p) => p.description && p.place_id && !isLikelyOutsideDaNangAddress(p.description))
      .map((p) => ({
        displayName: p.description!,
        placeId: p.place_id!,
      }))
      .slice(0, 5);
  }

  async getPlaceDetail(placeId: string): Promise<GeocodeCandidate> {
    const params = new URLSearchParams({
      place_id: placeId.trim(),
      api_key: this.apiKey,
    });

    const data = await fetchJsonWithTimeout<{
      status?: string;
      result?: {
        formatted_address?: string;
        name?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
      };
    }>(`https://rsapi.goong.io/place/detail?${params.toString()}`);

    const lat = Number(data.result?.geometry?.location?.lat);
    const lng = Number(data.result?.geometry?.location?.lng);
    if (!isValidCoord(lat, lng)) {
      throw new Error('Không lấy được tọa độ của địa điểm đã chọn.');
    }
    if (!isWithinDaNangBounds({ latitude: lat, longitude: lng })) {
      throw new OutOfServiceAreaError('Địa điểm này nằm ngoài khu vực phục vụ TP. Đà Nẵng.');
    }

    return {
      displayName: data.result?.formatted_address || data.result?.name || '',
      latitude: lat,
      longitude: lng,
      placeId,
    };
  }

  async getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult> {
    const routes = await this.getDrivingRoutes(from, to);
    return routes[0];
  }

  async getDrivingRoutes(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult[]> {
    const params = new URLSearchParams({
      origin: `${from.latitude},${from.longitude}`,
      destination: `${to.latitude},${to.longitude}`,
      vehicle: 'car',
      alternatives: 'true',
      api_key: this.apiKey,
    });

    const data = await fetchJsonWithTimeout<{
      routes?: Array<{
        summary?: string;
        legs?: Array<{
          distance?: { value?: number };
          duration?: { value?: number };
        }>;
        overview_polyline?: { points?: string };
      }>;
    }>(`https://rsapi.goong.io/direction?${params.toString()}`);

    const parsed: DrivingRouteResult[] = [];
    for (const route of (data.routes ?? []).slice(0, 3)) {
      const distanceMeters = route?.legs?.[0]?.distance?.value;
      const durationSeconds = route?.legs?.[0]?.duration?.value;
      const encoded = route?.overview_polyline?.points;
      if (typeof distanceMeters !== 'number' || !encoded) continue;

      parsed.push({
        distanceKm: roundDistanceKm(distanceMeters / 1000),
        durationSeconds: typeof durationSeconds === 'number' ? durationSeconds : undefined,
        summary: route.summary?.trim() || undefined,
        geometry: decodePolyline(encoded),
        encodedPolyline: encoded,
      });
    }

    if (parsed.length === 0) {
      throw new Error('Goong Direction không tìm thấy tuyến đường bộ phù hợp.');
    }

    return parsed;
  }

  async reverseGeocode(point: GeoPoint): Promise<string | null> {
    const params = new URLSearchParams({
      latlng: `${point.latitude},${point.longitude}`,
      api_key: this.apiKey,
    });
    const data = await fetchJsonWithTimeout<{
      results?: Array<{ formatted_address?: string; name?: string }>;
    }>(`https://rsapi.goong.io/geocode?${params.toString()}`);
    const first = data.results?.[0];
    return first?.formatted_address?.trim() || first?.name?.trim() || null;
  }
}

export class OsmRoutingProvider implements RoutingProvider {
  async geocodeAddress(query: string): Promise<GeocodeCandidate[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];

    const biasedQuery = /đà\s*nẵng|da\s*nang/i.test(trimmed)
      ? trimmed
      : `${trimmed}, Đà Nẵng`;

    const params = new URLSearchParams({
      q: biasedQuery,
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
      .filter(
        (item) =>
          isValidCoord(item.latitude, item.longitude) &&
          isWithinDaNangBounds({ latitude: item.latitude, longitude: item.longitude })
      );
  }

  async getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult> {
    const routes = await this.getDrivingRoutes(from, to);
    return routes[0];
  }

  async getDrivingRoutes(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult[]> {
    const coords = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&alternatives=true`;

    const data = await fetchJsonWithTimeout<{
      code: string;
      routes?: Array<{
        distance: number;
        duration?: number;
        legs?: Array<{ summary?: string }>;
        geometry: { coordinates: [number, number][] };
      }>;
    }>(url, { 'User-Agent': USER_AGENT });

    if (data.code !== 'Ok' || !data.routes?.length) {
      throw new Error('Không tìm được tuyến đường bộ phù hợp giữa hai tọa độ.');
    }

    return data.routes.slice(0, 3).map((route) => ({
      distanceKm: roundDistanceKm(route.distance / 1000),
      durationSeconds: typeof route.duration === 'number' ? route.duration : undefined,
      summary: route.legs?.[0]?.summary?.trim() || undefined,
      geometry: route.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]),
    }));
  }

  async reverseGeocode(point: GeoPoint): Promise<string | null> {
    const params = new URLSearchParams({
      lat: String(point.latitude),
      lon: String(point.longitude),
      format: 'jsonv2',
    });
    const data = await fetchJsonWithTimeout<{ display_name?: string }>(
      `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
      { 'User-Agent': USER_AGENT }
    );
    return data.display_name?.trim() || null;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class TtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(
    private readonly maxSize: number,
    private readonly ttlMs: number
  ) {}

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }
}

export interface RoutingServiceOptions {
  dailyQuotaLimit?: number;
  cacheTtlMs?: number;
}

export class RoutingService {
  private readonly geocodeCache: TtlCache<GeocodeCandidate[]>;
  private readonly placeDetailCache: TtlCache<GeocodeCandidate>;
  private readonly reverseCache: TtlCache<string>;
  private readonly routeCache: TtlCache<DrivingRouteResult>;
  private readonly routesCache: TtlCache<DrivingRouteResult[]>;
  private readonly dailyQuotaLimit: number;
  private quotaDate = todayKey();
  private quotaUsedToday = 0;

  constructor(
    private readonly provider: RoutingProvider = createDefaultRoutingProvider(),
    private readonly config: PricingConfig = DEFAULT_PRICING_CONFIG,
    options: RoutingServiceOptions = {}
  ) {
    const ttlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.dailyQuotaLimit = options.dailyQuotaLimit ?? DEFAULT_DAILY_QUOTA_GUARD;
    this.geocodeCache = new TtlCache<GeocodeCandidate[]>(DEFAULT_MAX_GEOCODE_CACHE, ttlMs);
    this.placeDetailCache = new TtlCache<GeocodeCandidate>(DEFAULT_MAX_GEOCODE_CACHE, ttlMs);
    this.reverseCache = new TtlCache<string>(DEFAULT_MAX_GEOCODE_CACHE, ttlMs);
    this.routeCache = new TtlCache<DrivingRouteResult>(DEFAULT_MAX_ROUTE_CACHE, ttlMs);
    this.routesCache = new TtlCache<DrivingRouteResult[]>(DEFAULT_MAX_ROUTE_CACHE, ttlMs);
  }

  getConfig(): PricingConfig {
    return this.config;
  }

  getQuotaStatus(): { date: string; usedToday: number; dailyLimit: number } {
    this.rolloverQuotaIfNeeded();
    return {
      date: this.quotaDate,
      usedToday: this.quotaUsedToday,
      dailyLimit: this.dailyQuotaLimit,
    };
  }

  private rolloverQuotaIfNeeded(): void {
    const today = todayKey();
    if (this.quotaDate !== today) {
      this.quotaDate = today;
      this.quotaUsedToday = 0;
    }
  }

  private consumeQuota(): void {
    this.rolloverQuotaIfNeeded();
    if (this.quotaUsedToday >= this.dailyQuotaLimit) {
      throw new DailyQuotaExceededError();
    }
    this.quotaUsedToday += 1;
  }

  async geocode(query: string): Promise<GeocodeCandidate[]> {
    const key = makeGeocodeCacheKey(query);
    if (key.length < 2) return [];

    const cached = this.geocodeCache.get(key);
    if (cached) return cached;

    this.consumeQuota();
    const results = await this.provider.geocodeAddress(query);
    this.geocodeCache.set(key, results);
    return results;
  }

  async reverseGeocode(point: GeoPoint): Promise<string | null> {
    if (!isWithinDaNangBounds(point)) {
      throw new OutOfServiceAreaError();
    }
    const key = `${roundCoordKey(point.latitude)},${roundCoordKey(point.longitude)}`;
    const cached = this.reverseCache.get(key);
    if (cached) return cached;
    if (!this.provider.reverseGeocode) return null;

    try {
      this.consumeQuota();
      const label = await this.provider.reverseGeocode(point);
      if (label) {
        this.reverseCache.set(key, label);
      }
      return label;
    } catch {
      return null;
    }
  }

  async getPlaceDetail(placeId: string): Promise<GeocodeCandidate> {
    const key = placeId.trim();
    if (!key) {
      throw new Error('Thiếu mã địa điểm (placeId).');
    }

    const cached = this.placeDetailCache.get(key);
    if (cached) return cached;

    if (!this.provider.getPlaceDetail) {
      throw new Error('Nhà cung cấp bản đồ hiện tại không hỗ trợ place-detail.');
    }

    this.consumeQuota();
    const detail = await this.provider.getPlaceDetail(key);
    this.placeDetailCache.set(key, detail);
    return detail;
  }

  private async getCachedDrivingRoute(
    from: GeoPoint,
    to: GeoPoint
  ): Promise<DrivingRouteResult> {
    const key = makeRouteCacheKey(from, to);
    const cached = this.routeCache.get(key);
    if (cached) return cached;

    this.consumeQuota();
    const result = await this.provider.getDrivingRoute(from, to);
    this.routeCache.set(key, result);
    return result;
  }

  private async getCachedDrivingRoutes(
    from: GeoPoint,
    to: GeoPoint
  ): Promise<DrivingRouteResult[]> {
    const key = makeRouteCacheKey(from, to);
    const cached = this.routesCache.get(key);
    if (cached) return cached;

    this.consumeQuota();
    const results = this.provider.getDrivingRoutes
      ? await this.provider.getDrivingRoutes(from, to)
      : [await this.provider.getDrivingRoute(from, to)];

    const normalized = results.slice(0, 3);
    if (normalized.length > 0 && !this.routeCache.get(key)) {
      this.routeCache.set(key, normalized[0]);
    }
    this.routesCache.set(key, normalized);
    return normalized;
  }

  async getDirections(
    origin: GeoPoint,
    destination: GeoPoint
  ): Promise<DirectionsResponse> {
    if (!isWithinDaNangBounds(origin) || !isWithinDaNangBounds(destination)) {
      throw new OutOfServiceAreaError(
        'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.'
      );
    }

    const rawRoutes = await this.getCachedDrivingRoutes(origin, destination);
    const routes: RouteAlternative[] = rawRoutes.map((route, index) => {
      const durationMinutes = computeRouteDurationMinutes(route);

      return {
        id: `route-${index + 1}`,
        distanceKm: roundDistanceKm(Math.max(0, route.distanceKm)),
        durationMinutes,
        ...(route.summary ? { summary: route.summary } : {}),
        geometry: route.geometry,
        encodedPolyline: route.encodedPolyline ?? null,
      };
    });

    return {
      routes,
      straightLineDistanceKm: haversineDistanceKm(origin, destination),
    };
  }

  async previewRouteAndQuote(
    pickup: GeoPoint,
    dropoff: GeoPoint
  ): Promise<RoutePreviewResponse> {
    if (!isWithinDaNangBounds(pickup) || !isWithinDaNangBounds(dropoff)) {
      throw new OutOfServiceAreaError(
        'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.'
      );
    }

    const airDistKm = haversineDistanceKm(this.config.depot, pickup);
    const needsApproachRoute = airDistKm > this.config.freeApproachRadiusKm;

    const [approachRoute, transitRoute] = await Promise.all([
      needsApproachRoute
        ? this.getCachedDrivingRoute(this.config.depot, pickup)
        : Promise.resolve(null),
      this.getCachedDrivingRoute(pickup, dropoff),
    ]);

    const quote = calculateDistancePricing({
      pickup,
      approachRouteKm: approachRoute?.distanceKm ?? null,
      transitRouteKm: transitRoute.distanceKm,
      config: this.config,
    });

    return {
      quote,
      estimatedDurationMinutes: computeRouteDurationMinutes(transitRoute),
      approachGeometry: approachRoute?.geometry ?? null,
      transitGeometry: transitRoute.geometry,
      approachPolyline: approachRoute?.encodedPolyline ?? null,
      transitPolyline: transitRoute.encodedPolyline ?? null,
    };
  }

  async estimateDurationMinutes(origin: GeoPoint, destination: GeoPoint): Promise<number> {
    if (!isWithinDaNangBounds(origin) || !isWithinDaNangBounds(destination)) {
      throw new OutOfServiceAreaError(
        'Dịch vụ hiện chỉ phục vụ trong khu vực TP. Đà Nẵng.'
      );
    }
    const route = await this.getCachedDrivingRoute(origin, destination);
    return computeRouteDurationMinutes(route);
  }

  async tryComputeQuoteForBooking(
    pickup: GeoPoint,
    dropoff: GeoPoint
  ): Promise<RoutePreviewResponse | null> {
    if (!isWithinDaNangBounds(pickup) || !isWithinDaNangBounds(dropoff)) {
      throw new OutOfServiceAreaError();
    }
    try {
      return await this.previewRouteAndQuote(pickup, dropoff);
    } catch (err) {
      if (err instanceof OutOfServiceAreaError) throw err;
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
