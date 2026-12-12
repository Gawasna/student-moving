import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistancePricing,
  decodePolyline,
  DEFAULT_PRICING_CONFIG,
  haversineDistanceKm,
  isLikelyOutsideDaNangAddress,
  isWithinDaNangBounds,
  PricingConfig,
} from '../src/pricing.js';

const testConfig: PricingConfig = {
  ...DEFAULT_PRICING_CONFIG,
  depot: { latitude: 16.0544, longitude: 108.2022 },
  freeApproachRadiusKm: 5,
  approachRatePerKmVnd: 10000,
  transitRatePerKmVnd: 25000,
};

test('haversineDistanceKm returns 0 for identical coordinates', () => {
  const dist = haversineDistanceKm(testConfig.depot, testConfig.depot);
  assert.equal(dist, 0);
});

test('calculateDistancePricing waives leg 1 fee when pickup is within free radius in Da Nang', () => {
  // ~1.5km from Hai Chau depot
  const pickup = { latitude: 16.065, longitude: 108.21 };
  const result = calculateDistancePricing({
    pickup,
    approachRouteKm: 2.3,
    transitRouteKm: 4.5,
    config: testConfig,
  });

  assert.equal(result.isWithinFreeRadius, true);
  assert.ok(result.approachAirDistanceKm <= 5);
  assert.equal(result.approachRouteDistanceKm, null);
  assert.equal(result.approachFee, 0);
  assert.equal(result.transitRouteDistanceKm, 4.5);
  assert.equal(result.transitFee, 112500);
  assert.equal(result.estimatedTotalFee, 112500);
});

test('calculateDistancePricing charges leg 1 on actual route distance when pickup is outside free radius', () => {
  // ~10km northwest (Hoa Khanh / Lien Chieu)
  const pickup = { latitude: 16.12, longitude: 108.13 };
  const result = calculateDistancePricing({
    pickup,
    approachRouteKm: 12.4,
    transitRouteKm: 6.2,
    config: testConfig,
  });

  assert.equal(result.isWithinFreeRadius, false);
  assert.ok(result.approachAirDistanceKm > 5);
  assert.equal(result.approachRouteDistanceKm, 12.4);
  assert.equal(result.approachFee, 124000);
  assert.equal(result.transitFee, 155000);
  assert.equal(result.estimatedTotalFee, 279000);
});

test('isWithinDaNangBounds accepts Da Nang coords and rejects HCM/Hanoi/Hue', () => {
  assert.equal(isWithinDaNangBounds({ latitude: 16.0544, longitude: 108.2022 }), true);
  assert.equal(isWithinDaNangBounds({ latitude: 10.87, longitude: 106.803 }), false); // HCM
  assert.equal(isWithinDaNangBounds({ latitude: 21.0285, longitude: 105.8542 }), false); // Hanoi
  assert.equal(isWithinDaNangBounds({ latitude: 16.4637, longitude: 107.5909 }), false); // Hue
});

test('isLikelyOutsideDaNangAddress flags explicit other-province addresses', () => {
  assert.equal(isLikelyOutsideDaNangAddress('120 Nguyễn Văn Linh, Hải Châu, Đà Nẵng'), false);
  assert.equal(isLikelyOutsideDaNangAddress('KTX Khu A, Thủ Đức, TP.HCM'), true);
  assert.equal(isLikelyOutsideDaNangAddress('91 Trung Kính, Cầu Giấy, Hà Nội'), true);
});

test('decodePolyline decodes Goong/Google encoded polyline into [lat, lng] pairs', () => {
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(pts.length, 3);
  assert.ok(Math.abs(pts[0][0] - 38.5) < 1e-5);
  assert.ok(Math.abs(pts[0][1] - -120.2) < 1e-5);
  assert.ok(Math.abs(pts[2][0] - 43.252) < 1e-5);
});
