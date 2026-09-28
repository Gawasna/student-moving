import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  referencePrices,
  exampleQuotation,
  pricingFactors,
  costConditions,
  pricingNotes,
} from '../../src/routes/pricing/data/pricing.mock';

/**
 * Feature Contract Test: Pricing Model & Quotation Integrity
 * Ownership: apps/web
 * Traceability: specs/designs/SPEC-DESIGN-PRICING-v0.2.md
 */
describe('Frontend Feature: Pricing Model Contract', () => {
  it('should maintain 3 reference pricing room tiers with transparent estimates', () => {
    assert.strictEqual(referencePrices.length, 3);
    const tierCategories = referencePrices.map((t) => t.category);
    assert.ok(tierCategories.includes('Chuyển phòng nhỏ'));
    assert.ok(tierCategories.includes('Chuyển phòng tiêu chuẩn'));
    assert.ok(tierCategories.includes('Chuyển nhiều đồ'));
  });

  it('should verify the mathematical integrity of the example quotation (sum equals 300,000 VND for 4.5km)', () => {
    const { breakdown, totalReference, context } = exampleQuotation;
    assert.strictEqual(context.distance, '4.5 km');

    const parseVND = (str: string) => parseInt(str.replace(/\D/g, ''), 10);
    const computedSum = breakdown.reduce((acc, curr) => acc + parseVND(curr.amount), 0);
    const expectedTotal = parseVND(totalReference);

    assert.strictEqual(computedSum, 300000);
    assert.strictEqual(expectedTotal, 300000);
    assert.strictEqual(computedSum, expectedTotal);
  });

  it('should maintain 4 transparent pricing factors and 4 cost conditions', () => {
    assert.strictEqual(pricingFactors.length, 4);
    assert.strictEqual(costConditions.length, 4);
  });

  it('should enforce No-Payment Simulation invariant (explicitly stating no online payment on website)', () => {
    const notesCombined = pricingNotes.join(' ');
    assert.match(
      notesCombined,
      /không thực hiện thu phí trực tuyến|không thanh toán trực tuyến|nghiệm thu thanh toán trực tiếp/i
    );
  });
});
