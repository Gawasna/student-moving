import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEconomyQuote,
  calculateEconomySettlement,
  calculateTieredTransitFee,
  DEFAULT_ECONOMY_CONFIG,
  recommendVehicleTierByVolume,
} from '../src/economy/index.js';

const DEPOT = DEFAULT_ECONOMY_CONFIG.depot;
const NEAR_DEPOT_POINT = { latitude: 16.035, longitude: 108.215 }; // ~0.5km from depot
const FAR_POINT = { latitude: 16.12, longitude: 108.13 }; // ~13km from depot

test('calculateEconomyQuote handles 3.04km within tolerance & free radius (3 scenarios from spec)', () => {
  // Scenario 1: Self-load (Van 500kg, 3.04km within 0.1km tolerance)
  const s1 = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: NEAR_DEPOT_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 2.5,
    transitRouteKm: 3.04,
    returnRouteKm: 3.0,
  });
  assert.equal(s1.distance.isWithinFreePickupRadius, true);
  assert.equal(s1.distance.isWithinFreeReturnRadius, true);
  assert.equal(s1.subtotals.transportVnd, 125000);
  assert.equal(s1.baseTotalVnd, 125000);

  // Scenario 2: 1 helper + 1 mini fridge
  const s2 = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: NEAR_DEPOT_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 2.5,
    transitRouteKm: 3.04,
    returnRouteKm: 3.0,
    laborHelperCount: 1,
    bulkyItems: [{ type: 'REFRIGERATOR', quantity: 1 }],
  });
  assert.equal(s2.subtotals.laborVnd, 120000);
  assert.equal(s2.subtotals.bulkyItemsVnd, 30000);
  assert.equal(s2.baseTotalVnd, 275000);

  // Scenario 3: 2 helpers + fridge + washing machine + 1st floor stairs (1 level above ground)
  const s3 = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: NEAR_DEPOT_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 2.5,
    transitRouteKm: 3.04,
    returnRouteKm: 3.0,
    laborHelperCount: 2,
    bulkyItems: [
      { type: 'REFRIGERATOR', quantity: 1 },
      { type: 'WASHING_MACHINE', quantity: 1 },
    ],
    dropoffAccess: { stairFloors: 1, hasElevator: false, alleyDistanceMeters: 10 },
  });
  assert.equal(s3.baseTotalVnd, 450000);
});

test('calculateEconomyQuote charges only excess approach distance and caps deadhead fee', () => {
  // 6km approach road vs 4km free radius => 2km * 6000 = 12,000đ (no discontinuous jump)
  const moderate = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: FAR_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 6,
    transitRouteKm: 3,
    returnRouteKm: 3,
  });
  assert.equal(moderate.distance.isWithinFreePickupRadius, false);
  assert.equal(moderate.distance.approachBillableKm, 2);
  assert.equal(moderate.subtotals.transportVnd, 125000 + 12000);

  // 20km approach road => 16km * 6000 = 96,000đ -> capped at 50,000đ
  const capped = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: FAR_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 20,
    transitRouteKm: 3,
    returnRouteKm: 3,
  });
  assert.equal(capped.subtotals.transportVnd, 125000 + 50000);
  const approachLine = capped.lineItems.find((i) => i.code === 'APPROACH_DEADHEAD');
  assert.equal(approachLine?.meta?.isCapped, true);
});

test('calculateTieredTransitFee applies tapered rate after 10km', () => {
  const tiers = DEFAULT_ECONOMY_CONFIG.vehicles.VAN_500.transitTiers;
  // 15km total: 3km included, 7km * 12,000 (84,000) + 5km * 9,000 (45,000) = 129,000
  assert.equal(calculateTieredTransitFee(15, 3, 0.1, tiers), 129000);
  // 3.1km within tolerance (3 + 0.1) => 0
  assert.equal(calculateTieredTransitFee(3.1, 3, 0.1, tiers), 0);
  // 3.2km beyond tolerance => (3.2 - 3) * 12,000 = 2,400
  assert.equal(calculateTieredTransitFee(3.2, 3, 0.1, tiers), 2400);
});

test('calculateEconomyQuote applies return deadhead penalty when dropoff is far from depot', () => {
  const result = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: DEPOT,
    dropoff: FAR_POINT,
    approachRouteKm: 1,
    transitRouteKm: 3,
    returnRouteKm: 14, // 4km beyond 10km free return radius => 4 * 6000 = 24,000đ
  });
  assert.equal(result.distance.isWithinFreeReturnRadius, false);
  assert.equal(result.distance.returnBillableKm, 4);
  assert.equal(result.subtotals.transportVnd, 125000 + 24000);
});

test('calculateEconomyQuote computes stair/elevator and alley friction properly', () => {
  const result = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: NEAR_DEPOT_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 2,
    transitRouteKm: 3,
    returnRouteKm: 2,
    pickupAccess: { stairFloors: 3, hasElevator: false, alleyDistanceMeters: 45 },
    dropoffAccess: { stairFloors: 5, hasElevator: true, alleyDistanceMeters: 15 },
  });
  // Pickup: 3 floors * 25k = 75k; alley 45m => 25m excess => ceil(25/20)=2 blocks * 30k = 60k
  // Dropoff: hasElevator = true (0đ), alley 15m <= 20m (0đ)
  assert.equal(result.subtotals.frictionVnd, 75000 + 60000);
});

test('calculateEconomyQuote marks preliminary quote when only must-have fields exist', () => {
  const preliminary = calculateEconomyQuote({
    vehicleTier: 'MINI_TRUCK_350',
    pickup: NEAR_DEPOT_POINT,
    dropoff: NEAR_DEPOT_POINT,
    transitRouteKm: 5,
    isPreliminary: true,
  });
  assert.equal(preliminary.isPreliminary, true);
  assert.ok(preliminary.notes.length >= 1);
  // 105k + (5 - 3) * 10k = 125k
  assert.equal(preliminary.baseTotalVnd, 125000);
});

test('calculateEconomySettlement reconciles locked quote with post-confirm adjustment ledger', () => {
  const locked = calculateEconomyQuote({
    vehicleTier: 'VAN_500',
    pickup: NEAR_DEPOT_POINT,
    dropoff: NEAR_DEPOT_POINT,
    approachRouteKm: 2,
    transitRouteKm: 3,
    returnRouteKm: 2,
    laborHelperCount: 1,
    bulkyItems: [{ type: 'REFRIGERATOR', quantity: 1 }],
  });
  assert.equal(locked.baseTotalVnd, 275000);

  const settlement = calculateEconomySettlement(locked, [
    {
      id: 'adj-1',
      category: 'BULKY_ITEM',
      amountVnd: -30000,
      reason: 'Khách đã bán tủ lạnh trước khi chuyển',
      reportedBy: 'CUSTOMER',
      createdByStaffId: 'coord-1',
      createdAt: '2026-12-09T02:00:00.000Z',
    },
    {
      id: 'adj-2',
      category: 'FRICTION',
      amountVnd: 50000,
      reason: 'Phát sinh 2 tầng thang bộ tại điểm đến',
      reportedBy: 'STAFF',
      createdByStaffId: 'coord-1',
      createdAt: '2026-12-09T02:05:00.000Z',
    },
  ]);

  assert.equal(settlement.lockedBaseTotalVnd, 275000);
  assert.equal(settlement.adjustmentTotalVnd, 20000);
  assert.equal(settlement.finalTotalVnd, 295000);
  assert.equal(settlement.categoryTotals.BULKY_ITEM, 0);
  assert.equal(settlement.categoryTotals.FRICTION, 50000);
  assert.equal(settlement.categoryTotals.LABOR, 120000);
  assert.equal(settlement.categoryTotals.TRANSPORT, 125000);
});

test('recommendVehicleTierByVolume maps m3 volume to appropriate tier', () => {
  assert.equal(recommendVehicleTierByVolume(1.8), 'MINI_TRUCK_350');
  assert.equal(recommendVehicleTierByVolume(3.5), 'VAN_500');
  assert.equal(recommendVehicleTierByVolume(8.0), 'TRUCK_1000');
});
