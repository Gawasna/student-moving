import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistancePricing,
  DEFAULT_PRICING_CONFIG,
  haversineDistanceKm,
  PricingConfig,
} from '../src/pricing.js';

const testConfig: PricingConfig = {
  ...DEFAULT_PRICING_CONFIG,
  depot: { latitude: 10.87, longitude: 106.803 },
  freeApproachRadiusKm: 5,
  approachRatePerKmVnd: 10000,
  transitRatePerKmVnd: 25000,
};

test('haversineDistanceKm returns 0 for identical coordinates', () => {
  const dist = haversineDistanceKm(testConfig.depot, testConfig.depot);
  assert.equal(dist, 0);
});

test('calculateDistancePricing waives leg 1 fee when pickup is within free radius', () => {
  // ~1.5km from depot
  const pickup = { latitude: 10.88, longitude: 106.81 };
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
  // ~11km north of depot
  const pickup = { latitude: 10.97, longitude: 106.803 };
  const result = calculateDistancePricing({
    pickup,
    approachRouteKm: 13.4,
    transitRouteKm: 6.2,
    config: testConfig,
  });

  assert.equal(result.isWithinFreeRadius, false);
  assert.ok(result.approachAirDistanceKm > 5);
  assert.equal(result.approachRouteDistanceKm, 13.4);
  assert.equal(result.approachFee, 134000);
  assert.equal(result.transitFee, 155000);
  assert.equal(result.estimatedTotalFee, 289000);
});
