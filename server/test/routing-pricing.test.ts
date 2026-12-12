import test from 'node:test';
import assert from 'node:assert/strict';
import { decodePolyline, DEFAULT_PRICING_CONFIG, GeoPoint } from '@student-moving/shared';
import {
  DailyQuotaExceededError,
  DrivingRouteResult,
  OutOfServiceAreaError,
  RoutingProvider,
  RoutingService,
} from '../src/services/routing.service';

class StubRoutingProvider implements RoutingProvider {
  public routeCalls: Array<{ from: GeoPoint; to: GeoPoint }> = [];
  public geocodeCalls: string[] = [];

  constructor(private readonly shouldFail = false) {}

  async geocodeAddress(query: string) {
    this.geocodeCalls.push(query);
    return [{ displayName: query, latitude: 16.0544, longitude: 108.2022 }];
  }

  async getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult> {
    this.routeCalls.push({ from, to });
    if (this.shouldFail) {
      throw new Error('Upstream timeout');
    }
    return {
      distanceKm: 6.4,
      geometry: [
        [from.latitude, from.longitude],
        [to.latitude, to.longitude],
      ],
      encodedPolyline: '_p~iF~ps|U_ulLnnqC',
    };
  }
}

const daNangConfig = {
  ...DEFAULT_PRICING_CONFIG,
  depot: { latitude: 16.0544, longitude: 108.2022 },
  freeApproachRadiusKm: 5,
};

test('RoutingService skips approach route call when pickup is inside Da Nang free radius', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, daNangConfig);

  const pickup = { latitude: 16.065, longitude: 108.21 }; // Hai Chau
  const dropoff = { latitude: 16.04, longitude: 108.22 };

  const res = await service.previewRouteAndQuote(pickup, dropoff);

  assert.equal(provider.routeCalls.length, 1);
  assert.equal(res.quote.isWithinFreeRadius, true);
  assert.equal(res.approachGeometry, null);
  assert.equal(res.approachPolyline, null);
  assert.equal(res.transitPolyline, '_p~iF~ps|U_ulLnnqC');
  assert.equal(res.quote.approachFee, 0);
  assert.equal(res.quote.transitRouteDistanceKm, 6.4);
});

test('RoutingService computes approach route when pickup is outside free radius in Da Nang', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, daNangConfig);

  const pickup = { latitude: 16.12, longitude: 108.13 }; // Hoa Khanh (~10km)
  const dropoff = { latitude: 16.0544, longitude: 108.2022 };

  const res = await service.previewRouteAndQuote(pickup, dropoff);

  assert.equal(provider.routeCalls.length, 2);
  assert.equal(res.quote.isWithinFreeRadius, false);
  assert.ok(Array.isArray(res.approachGeometry));
  assert.equal(res.approachPolyline, '_p~iF~ps|U_ulLnnqC');
  assert.equal(res.quote.approachRouteDistanceKm, 6.4);
  assert.ok(res.quote.approachFee > 0);
});

test('RoutingService rejects coordinates outside Da Nang without calling provider', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, daNangConfig);

  await assert.rejects(
    () =>
      service.previewRouteAndQuote(
        { latitude: 10.87, longitude: 106.803 }, // TP.HCM
        { latitude: 16.0544, longitude: 108.2022 }
      ),
    OutOfServiceAreaError
  );
  assert.equal(provider.routeCalls.length, 0);
});

test('RoutingService caches route & geocode responses to preserve daily API quota', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, daNangConfig);

  const pickup = { latitude: 16.065, longitude: 108.21 };
  const dropoff = { latitude: 16.04, longitude: 108.22 };

  await service.previewRouteAndQuote(pickup, dropoff);
  await service.previewRouteAndQuote(pickup, dropoff);
  assert.equal(provider.routeCalls.length, 1);

  await service.geocode('Nguyễn Văn Linh');
  await service.geocode('  nguyễn văn linh  ');
  assert.equal(provider.geocodeCalls.length, 1);
  assert.equal(service.getQuotaStatus().usedToday, 2);
});

test('RoutingService enforces daily quota guard before exhausting limit', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, daNangConfig, { dailyQuotaLimit: 1 });

  await service.geocode('Bạch Đằng');
  await assert.rejects(() => service.geocode('Lê Duẩn'), DailyQuotaExceededError);
  assert.equal(provider.geocodeCalls.length, 1);
});

test('RoutingService.tryComputeQuoteForBooking returns null gracefully when provider fails', async () => {
  const provider = new StubRoutingProvider(true);
  const service = new RoutingService(provider, daNangConfig);

  const res = await service.tryComputeQuoteForBooking(
    { latitude: 16.065, longitude: 108.21 },
    { latitude: 16.04, longitude: 108.22 }
  );

  assert.equal(res, null);
});

test('decodePolyline decodes Goong/Google encoded polyline into [lat, lng] pairs', () => {
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(pts.length, 3);
  assert.ok(Math.abs(pts[0][0] - 38.5) < 1e-5);
});

class MultiRouteStubProvider extends StubRoutingProvider {
  public multiRouteCalls = 0;

  async getDrivingRoutes(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult[]> {
    this.multiRouteCalls += 1;
    return [
      {
        distanceKm: 5.2,
        durationSeconds: 780,
        summary: 'Đường Nguyễn Văn Linh',
        geometry: [
          [from.latitude, from.longitude],
          [to.latitude, to.longitude],
        ],
      },
      {
        distanceKm: 6.1,
        durationSeconds: 900,
        summary: 'Đường Điện Biên Phủ',
        geometry: [
          [from.latitude, from.longitude],
          [(from.latitude + to.latitude) / 2 + 0.005, (from.longitude + to.longitude) / 2],
          [to.latitude, to.longitude],
        ],
      },
    ];
  }
}

test('RoutingService.getDirections returns multiple optimal routes with distance, duration, and caching', async () => {
  const provider = new MultiRouteStubProvider();
  const service = new RoutingService(provider, daNangConfig);

  const origin = { latitude: 16.065, longitude: 108.21 };
  const destination = { latitude: 16.04, longitude: 108.22 };

  const first = await service.getDirections(origin, destination);
  assert.equal(first.routes.length, 2);
  assert.equal(first.routes[0].id, 'route-1');
  assert.equal(first.routes[0].distanceKm, 5.2);
  assert.equal(first.routes[0].durationMinutes, 13);
  assert.equal(first.routes[0].summary, 'Đường Nguyễn Văn Linh');
  assert.equal(first.routes[1].id, 'route-2');
  assert.equal(first.routes[1].durationMinutes, 15);
  assert.ok(first.straightLineDistanceKm > 0);

  // Cached call should not hit provider or consume extra quota
  const second = await service.getDirections(origin, destination);
  assert.equal(second.routes.length, 2);
  assert.equal(provider.multiRouteCalls, 1);
  assert.equal(service.getQuotaStatus().usedToday, 1);
});

test('RoutingService.getDirections rejects coordinates outside Da Nang bounds', async () => {
  const provider = new MultiRouteStubProvider();
  const service = new RoutingService(provider, daNangConfig);

  await assert.rejects(
    () =>
      service.getDirections(
        { latitude: 16.065, longitude: 108.21 },
        { latitude: 10.77, longitude: 106.69 }
      ),
    OutOfServiceAreaError
  );
  assert.equal(provider.multiRouteCalls, 0);
});
