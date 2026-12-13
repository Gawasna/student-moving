import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ECONOMY_CONFIG,
  calculateEconomySettlement,
  suggestBulkyItemAdjustments,
} from '../src/index.js';

test('suggestBulkyItemAdjustments returns positive and negative adjustments correctly', () => {
  const declared = [
    { type: 'REFRIGERATOR' as const, quantity: 2 },
    { type: 'WASHING_MACHINE' as const, quantity: 1 },
  ];

  const actual = [
    { id: 'item-1', bulkyItemType: 'REFRIGERATOR', quantity: 1, reconciliationStatus: 'ADJUSTED' },
    { id: 'item-2', bulkyItemType: 'WASHING_MACHINE', quantity: 0, reconciliationStatus: 'MISSING' },
    { id: 'item-3', bulkyItemType: 'MOTORBIKE', quantity: 1, reconciliationStatus: 'EXTRA' },
  ];

  const suggestions = suggestBulkyItemAdjustments(declared, actual, DEFAULT_ECONOMY_CONFIG);

  const fridge = suggestions.find((s) => s.bulkyItemType === 'REFRIGERATOR');
  assert.ok(fridge);
  assert.equal(fridge.deltaQuantity, -1);
  assert.equal(fridge.amountVnd, -DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.REFRIGERATOR);

  const washer = suggestions.find((s) => s.bulkyItemType === 'WASHING_MACHINE');
  assert.ok(washer);
  assert.equal(washer.deltaQuantity, -1);
  assert.equal(washer.amountVnd, -DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.WASHING_MACHINE);

  const bike = suggestions.find((s) => s.bulkyItemType === 'MOTORBIKE');
  assert.ok(bike);
  assert.equal(bike.deltaQuantity, 1);
  assert.equal(bike.amountVnd, DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.MOTORBIKE);

  const settlement = calculateEconomySettlement(
    {
      pricingVersion: DEFAULT_ECONOMY_CONFIG.version,
      subtotals: {
        transportVnd: 300000,
        laborVnd: 0,
        bulkyItemsVnd:
          2 * DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.REFRIGERATOR +
          DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.WASHING_MACHINE,
        frictionVnd: 0,
      },
      baseTotalVnd:
        300000 +
        2 * DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.REFRIGERATOR +
        DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.WASHING_MACHINE,
    },
    suggestions.map((s, idx) => ({
      id: `adj-${idx}`,
      category: 'BULKY_ITEM' as const,
      amountVnd: s.amountVnd,
      reason: s.reason,
      reportedBy: 'STAFF' as const,
      createdByStaffId: 'staff-1',
      createdAt: '2026-12-13T00:00:00.000Z',
    }))
  );

  assert.equal(
    settlement.finalTotalVnd,
    300000 +
      DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.REFRIGERATOR +
      DEFAULT_ECONOMY_CONFIG.bulkyItemRatesVnd.MOTORBIKE
  );
});
