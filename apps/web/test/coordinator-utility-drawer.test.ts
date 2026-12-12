import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToIsoDate,
  buildGoogleMapsDirectionsUrl,
  buildMonthCalendarCells,
  diffDaysBetween,
  evaluateBinaryOperation,
  formatCalculatorNumber,
  formatCoordinatePair,
  formatVietnameseFullDate,
  parseCoordinatePair,
  parseIsoDateLocal,
  sortToolsByUsage,
  validateCoordinateValues,
} from '../src/routes/staff/coordinator/components/utility-drawer/utilityDrawerHelpers';

describe('Coordinator Utility Drawer Helpers', () => {
  describe('1. Calculator evaluation & formatting', () => {
    it('evaluates basic operations and cleans floating point noise', () => {
      assert.deepStrictEqual(evaluateBinaryOperation(0.1, '+', 0.2), {
        ok: true,
        value: 0.3,
      });
      assert.deepStrictEqual(evaluateBinaryOperation(150000, '×', 3), {
        ok: true,
        value: 450000,
      });
      assert.deepStrictEqual(evaluateBinaryOperation(10, '-', 15), {
        ok: true,
        value: -5,
      });
      assert.deepStrictEqual(evaluateBinaryOperation(9, '÷', 2), {
        ok: true,
        value: 4.5,
      });
    });

    it('rejects division by zero without returning Infinity or NaN', () => {
      const result = evaluateBinaryOperation(42, '÷', 0);
      assert.strictEqual(result.ok, false);
    });

    it('formats large numbers with thousand separators', () => {
      assert.strictEqual(formatCalculatorNumber(1250000.5), '1,250,000.5');
      assert.strictEqual(formatCalculatorNumber(-0), '0');
    });
  });

  describe('2. Calendar & date calculations', () => {
    it('strictly validates ISO local dates', () => {
      assert.ok(parseIsoDateLocal('2026-12-08') !== null);
      assert.strictEqual(parseIsoDateLocal('2026-02-30'), null);
      assert.strictEqual(parseIsoDateLocal('invalid'), null);
    });

    it('computes signed day difference across months and leap years', () => {
      assert.strictEqual(diffDaysBetween('2026-12-08', '2026-12-15'), 7);
      assert.strictEqual(diffDaysBetween('2026-12-15', '2026-12-08'), -7);
      assert.strictEqual(diffDaysBetween('2024-02-28', '2024-03-01'), 2);
    });

    it('adds and subtracts days accurately', () => {
      assert.strictEqual(addDaysToIsoDate('2026-12-08', 7), '2026-12-15');
      assert.strictEqual(addDaysToIsoDate('2026-12-08', -10), '2026-11-28');
      assert.strictEqual(
        formatVietnameseFullDate('2026-12-08'),
        'Thứ Ba, 08/12/2026'
      );
    });

    it('builds a Monday-first 42-cell month calendar grid', () => {
      const cells = buildMonthCalendarCells(2026, 11); // December 2026 (Dec 1 is Tuesday)
      assert.strictEqual(cells.length, 42);
      assert.strictEqual(cells[0].iso, '2026-11-30');
      assert.strictEqual(cells[0].inCurrentMonth, false);
      assert.strictEqual(cells[1].iso, '2026-12-01');
      assert.strictEqual(cells[1].inCurrentMonth, true);
    });
  });

  describe('3. Coordinate parsing & validation', () => {
    it('parses comma, semicolon, whitespace, brackets, and N/S/E/W coordinate pairs', () => {
      assert.deepStrictEqual(parseCoordinatePair('16.0544, 108.2022'), {
        ok: true,
        latitude: 16.0544,
        longitude: 108.2022,
      });
      assert.deepStrictEqual(parseCoordinatePair('16.0544 108.2022'), {
        ok: true,
        latitude: 16.0544,
        longitude: 108.2022,
      });
      assert.deepStrictEqual(parseCoordinatePair('(16.0544; 108.2022)'), {
        ok: true,
        latitude: 16.0544,
        longitude: 108.2022,
      });
      assert.deepStrictEqual(parseCoordinatePair('16.0544° S, 108.2022° W'), {
        ok: true,
        latitude: -16.0544,
        longitude: -108.2022,
      });
      assert.strictEqual(formatCoordinatePair(16.0544, 108.2022), '16.054400, 108.202200');
    });

    it('rejects malformed or out-of-range coordinates', () => {
      assert.strictEqual(parseCoordinatePair('16.0544').ok, false);
      assert.strictEqual(validateCoordinateValues('95', '108.2').ok, false);
      assert.strictEqual(validateCoordinateValues('16.05', '181').ok, false);
      assert.strictEqual(validateCoordinateValues('abc', '108.2').ok, false);
    });
  });

  describe('4. Usage-frequency sorting', () => {
    it('sorts tools by descending usage count and preserves default order on ties', () => {
      assert.deepStrictEqual(sortToolsByUsage({}), [
        'calculator',
        'calendar',
        'map',
      ]);
      assert.deepStrictEqual(
        sortToolsByUsage({ calculator: 2, calendar: 8, map: 5 }),
        ['calendar', 'map', 'calculator']
      );
      assert.deepStrictEqual(
        sortToolsByUsage({ calculator: 3, calendar: 3, map: 10 }),
        ['map', 'calculator', 'calendar']
      );
    });
  });

  describe('5. Google Maps fallback directions URL', () => {
    it('builds a valid Google Maps URLs api=1 driving directions link', () => {
      const url = buildGoogleMapsDirectionsUrl(
        { latitude: 16.0544, longitude: 108.2022 },
        { latitude: 16.0712, longitude: 108.2215 }
      );
      const parsed = new URL(url);
      assert.strictEqual(parsed.origin + parsed.pathname, 'https://www.google.com/maps/dir/');
      assert.strictEqual(parsed.searchParams.get('api'), '1');
      assert.strictEqual(parsed.searchParams.get('origin'), '16.0544,108.2022');
      assert.strictEqual(parsed.searchParams.get('destination'), '16.0712,108.2215');
      assert.strictEqual(parsed.searchParams.get('travelmode'), 'driving');
    });
  });
});
