import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRICING_CONFIG, GeoPoint } from '@student-moving/shared';
import {
  decodePolyline,
  DrivingRouteResult,
  RoutingProvider,
  RoutingService,
} from '../src/services/routing.service';

class StubRoutingProvider implements RoutingProvider {
  public routeCalls: Array<{ from: GeoPoint; to: GeoPoint }> = [];

  constructor(private readonly shouldFail = false) {}

  async geocodeAddress(query: string) {
    return [{ displayName: query, latitude: 10.87, longitude: 106.8 }];
  }

  async getDrivingRoute(from: GeoPoint, to: GeoPoint): Promise<DrivingRouteResult> {
    this.routeCalls.push({ from, to });
    if (this.shouldFail) {
      throw new Error('OSRM network timeout');
    }
    return {
      distanceKm: 6.4,
      geometry: [
        [from.latitude, from.longitude],
        [to.latitude, to.longitude],
      ],
    };
  }
}

test('RoutingService skips approach route call when pickup is inside free radius', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, {
    ...DEFAULT_PRICING_CONFIG,
    depot: { latitude: 10.87, longitude: 106.803 },
    freeApproachRadiusKm: 5,
  });

  const pickup = { latitude: 10.88, longitude: 106.81 };
  const dropoff = { latitude: 10.85, longitude: 106.77 };

  const res = await service.previewRouteAndQuote(pickup, dropoff);

  assert.equal(provider.routeCalls.length, 1);
  assert.equal(res.quote.isWithinFreeRadius, true);
  assert.equal(res.approachGeometry, null);
  assert.equal(res.quote.approachFee, 0);
  assert.equal(res.quote.transitRouteDistanceKm, 6.4);
});

test('RoutingService computes approach route when pickup is outside free radius', async () => {
  const provider = new StubRoutingProvider();
  const service = new RoutingService(provider, {
    ...DEFAULT_PRICING_CONFIG,
    depot: { latitude: 10.87, longitude: 106.803 },
    freeApproachRadiusKm: 5,
  });

  const pickup = { latitude: 10.97, longitude: 106.803 };
  const dropoff = { latitude: 10.99, longitude: 106.82 };

  const res = await service.previewRouteAndQuote(pickup, dropoff);

  assert.equal(provider.routeCalls.length, 2);
  assert.equal(res.quote.isWithinFreeRadius, false);
  assert.ok(Array.isArray(res.approachGeometry));
  assert.equal(res.quote.approachRouteDistanceKm, 6.4);
  assert.ok(res.quote.approachFee > 0);
});

test('RoutingService.tryComputeQuoteForBooking returns null gracefully when provider fails', async () => {
  const provider = new StubRoutingProvider(true);
  const service = new RoutingService(provider);

  const res = await service.tryComputeQuoteForBooking(
    { latitude: 10.88, longitude: 106.81 },
    { latitude: 10.85, longitude: 106.77 }
  );

  assert.equal(res, null);
});

test('decodePolyline decodes Goong/Google encoded polyline into [lat, lng] pairs', () => {
  // Standard sample: (38.5, -120.2), (40.7, -120.95), (43.252, -126.453)
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(pts.length, 3);
  assert.ok(Math.abs(pts[0][0] - 38.5) < 1e-5);
  assert.ok(Math.abs(pts[0][1] - -120.2) < 1e-5);
  assert.ok(Math.abs(pts[2][0] - 43.252) < 1e-5);
});
