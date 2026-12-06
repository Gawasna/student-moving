import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BloomFilter,
  computeOptimalBloomParams,
  createPhoneBloomFilter,
  normalizeVietnamesePhone,
} from '../src/index.js';

describe('Shared Utility: BloomFilter', () => {
  describe('1. Optimal Parameter Calculation & Validation', () => {
    it('should compute optimal m and k for given capacity and false-positive rate', () => {
      const params = computeOptimalBloomParams(10_000, 0.01);
      // m = ceil(-10000 * ln(0.01) / (ln(2)^2)) = 95851
      // k = round((95851 / 10000) * ln(2)) = 7
      assert.strictEqual(params.bitCount, 95_851);
      assert.strictEqual(params.hashCount, 7);
    });

    it('should reject invalid expectedItems or falsePositiveRate', () => {
      assert.throws(() => computeOptimalBloomParams(0, 0.01), RangeError);
      assert.throws(() => computeOptimalBloomParams(-10, 0.01), RangeError);
      assert.throws(() => computeOptimalBloomParams(Number.NaN, 0.01), RangeError);
      assert.throws(() => computeOptimalBloomParams(100, 0), RangeError);
      assert.throws(() => computeOptimalBloomParams(100, 1), RangeError);
      assert.throws(() => computeOptimalBloomParams(100, -0.5), RangeError);
    });
  });

  describe('2. Zero False Negatives & Configurable False-Positive Rate', () => {
    it('should guarantee zero false negatives for all inserted items', () => {
      const filter = new BloomFilter({ expectedItems: 2000, falsePositiveRate: 0.01 });
      const inserted: string[] = [];
      for (let i = 0; i < 2000; i++) {
        const phone = `09${String(10000000 + i).padStart(8, '0')}`;
        inserted.push(phone);
        filter.add(phone);
      }

      assert.strictEqual(filter.itemCount, 2000);
      for (const phone of inserted) {
        assert.strictEqual(filter.mightContain(phone), true, `False negative for ${phone}`);
      }
    });

    it('should stay within empirical false-positive rate bounds', () => {
      const targetFpr = 0.01;
      const n = 2000;
      const filter = new BloomFilter({ expectedItems: n, falsePositiveRate: targetFpr });

      for (let i = 0; i < n; i++) {
        filter.add(`090${String(i).padStart(7, '0')}`);
      }

      const probeCount = 5000;
      let falsePositives = 0;
      for (let i = 0; i < probeCount; i++) {
        const unseen = `039${String(i).padStart(7, '0')}`;
        if (filter.mightContain(unseen)) {
          falsePositives += 1;
        }
      }

      const empiricalFpr = falsePositives / probeCount;
      // Allow generous statistical margin (3x target) so test is deterministic and non-flaky
      assert.ok(
        empiricalFpr <= targetFpr * 3,
        `Empirical FPR ${empiricalFpr} exceeded 3x target ${targetFpr}`
      );
    });

    it('should ignore empty or whitespace-only items', () => {
      const filter = new BloomFilter({ expectedItems: 100, falsePositiveRate: 0.01 });
      filter.add('');
      filter.add('   ');
      assert.strictEqual(filter.itemCount, 0);
      assert.strictEqual(filter.mightContain(''), false);
      assert.strictEqual(filter.mightContain('   '), false);
    });
  });

  describe('3. Phone Normalization & Serialization', () => {
    it('should normalize +84, 84, spaces, and dashes consistently', () => {
      const phoneFilter = createPhoneBloomFilter({
        expectedItems: 500,
        falsePositiveRate: 0.01,
      });

      phoneFilter.add(' +84 912-345.678 ');

      assert.strictEqual(phoneFilter.mightContain('0912345678'), true);
      assert.strictEqual(phoneFilter.mightContain('84912345678'), true);
      assert.strictEqual(phoneFilter.mightContain('+84912345678'), true);
      assert.strictEqual(phoneFilter.mightContain('0912 345 678'), true);
      assert.strictEqual(phoneFilter.mightContain('0987654321'), false);
    });

    it('should serialize and deserialize deterministically via toJSON / fromJSON', () => {
      const original = createPhoneBloomFilter({
        expectedItems: 200,
        falsePositiveRate: 0.01,
      });
      original.add('0912345678');
      original.add('+84987654321');

      const snapshot = original.toJSON();
      const restored = BloomFilter.fromJSON(snapshot, normalizeVietnamesePhone);

      assert.strictEqual(restored.bitCount, original.bitCount);
      assert.strictEqual(restored.hashCount, original.hashCount);
      assert.strictEqual(restored.itemCount, 2);
      assert.strictEqual(restored.mightContain('0912345678'), true);
      assert.strictEqual(restored.mightContain('0987654321'), true);
      assert.strictEqual(restored.mightContain('0355555555'), false);
    });

    it('should clear all bits on clear()', () => {
      const filter = createPhoneBloomFilter({ expectedItems: 100, falsePositiveRate: 0.01 });
      filter.add('0912345678');
      assert.strictEqual(filter.mightContain('0912345678'), true);

      filter.clear();
      assert.strictEqual(filter.itemCount, 0);
      assert.strictEqual(filter.mightContain('0912345678'), false);
    });
  });
});
