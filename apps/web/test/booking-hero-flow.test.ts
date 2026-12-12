import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVICE_PACKAGES,
  STUDENT_MOVING_CATALOG,
} from '@student-moving/shared';
import {
  isLeadTimeValid,
  formatAccessAddress,
  mapServerBookingErrorField,
  validateBookingFormInput,
} from '../src/features/customer/utils/bookingFormHelpers.js';

/**
 * Feature Contract Test: Hero Booking Flow & Volume Estimator
 * Ownership: apps/web
 * Traceability:
 * - specs/slices/TASK-SDLC-20261124-customer-h.md (FR-01.1 -> FR-01.6)
 * - AC-01.1 -> AC-01.6
 */
describe('Frontend Feature: Hero Booking Flow Contract (TASK-SDLC-20261124-customer-h)', () => {
  it('AC-01.1: should provide 3 standardized service packages with volume boundaries', () => {
    assert.strictEqual(SERVICE_PACKAGES.length, 3);

    const ids = SERVICE_PACKAGES.map((p) => p.id);
    assert.ok(ids.includes('student-mini'));
    assert.ok(ids.includes('standard-room'));
    assert.ok(ids.includes('shared-apartment'));

    SERVICE_PACKAGES.forEach((pkg) => {
      assert.ok(pkg.minVolumeM3 > 0);
      assert.ok(pkg.maxVolumeM3 > pkg.minVolumeM3);
      assert.ok(pkg.defaultBaseVolume >= pkg.minVolumeM3);
      assert.ok(pkg.recommendedVehicle.length > 0);
    });
  });

  it('AC-01.2: should maintain standard student moving items catalog with positive volume', () => {
    assert.ok(STUDENT_MOVING_CATALOG.length >= 6);

    const itemIds = STUDENT_MOVING_CATALOG.map((i) => i.id);
    assert.ok(itemIds.includes('desk'));
    assert.ok(itemIds.includes('mini-fridge'));
    assert.ok(itemIds.includes('box-standard'));
    assert.ok(itemIds.includes('fan'));
    assert.ok(itemIds.includes('single-mattress'));

    STUDENT_MOVING_CATALOG.forEach((item) => {
      assert.ok(item.volumeM3 > 0 && item.volumeM3 <= 2.0);
      assert.ok(item.name.length > 0);
    });
  });

  it('AC-01.2: should calculate total volume correctly for typical student room', () => {
    const desk = STUDENT_MOVING_CATALOG.find((i) => i.id === 'desk')!;
    const fridge = STUDENT_MOVING_CATALOG.find((i) => i.id === 'mini-fridge')!;
    const box = STUDENT_MOVING_CATALOG.find((i) => i.id === 'box-standard')!;
    const mattress = STUDENT_MOVING_CATALOG.find((i) => i.id === 'single-mattress')!;
    const fan = STUDENT_MOVING_CATALOG.find((i) => i.id === 'fan')!;

    const calculatedTotal =
      1 * desk.volumeM3 +
      1 * fridge.volumeM3 +
      4 * box.volumeM3 +
      1 * mattress.volumeM3 +
      1 * fan.volumeM3;

    const rounded = Math.round(calculatedTotal * 10) / 10;
    assert.strictEqual(rounded, 1.5);
  });

  it('AC-01.3: should validate lead time constraint (minimum 2 hours in advance)', () => {
    const now = Date.now();
    const oneHourLater = new Date(now + 60 * 60 * 1000).toISOString();
    const threeHoursLater = new Date(now + 3 * 60 * 60 * 1000).toISOString();

    assert.strictEqual(isLeadTimeValid(oneHourLater, now), false);
    assert.strictEqual(isLeadTimeValid(threeHoursLater, now), true);
  });

  it('AC-01.3: should format accessibility parameters into standardized address suffix', () => {
    const formatted = formatAccessAddress('KTX Khu B, DHQG TP.HCM', '4', 'no', 'truck');
    assert.ok(formatted.includes('Tầng 4'));
    assert.ok(formatted.includes('Thang bộ'));
    assert.ok(formatted.includes('Xe tải vào được'));

    const walkFormatted = formatAccessAddress('Hẻm 12', '', 'yes', 'walk');
    assert.ok(walkFormatted.includes('Tầng trệt'));
    assert.ok(walkFormatted.includes('Thang máy'));
    assert.ok(walkFormatted.includes('Hẻm sâu đi bộ > 50m'));
  });

  it('AC-01.3: should return field errors when booking form input is invalid', () => {
    const now = Date.now();
    const errors = validateBookingFormInput({
      phone: '123',
      pickupStreet: '   ',
      dropoffStreet: '',
      volume: '0',
      preferredTime: new Date(now + 30 * 60 * 1000).toISOString(),
      nowMs: now,
    });

    assert.ok(errors.phone);
    assert.ok(errors.pickupStreet);
    assert.ok(errors.dropoffStreet);
    assert.ok(errors.volume);
    assert.ok(errors.preferredTime);

    const validErrors = validateBookingFormInput({
      phone: '0901234567',
      pickupStreet: 'KTX Khu A',
      dropoffStreet: '123 Vo Van Ngan',
      volume: '3.5',
      preferredTime: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
      nowMs: now,
    });

    assert.deepStrictEqual(validErrors, {});
  });

  it('should reject addresses explicitly outside Da Nang and map server validation fields', () => {
    const now = Date.now();
    const outOfAreaErrors = validateBookingFormInput({
      phone: '0901234567',
      pickupStreet: '123 Cầu Giấy, Hà Nội',
      dropoffStreet: '45 Lê Lợi, TP.HCM',
      volume: '3.5',
      preferredTime: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
      nowMs: now,
    });

    assert.ok(outOfAreaErrors.pickupStreet);
    assert.ok(outOfAreaErrors.dropoffStreet);

    assert.strictEqual(mapServerBookingErrorField('pickupAddress'), 'pickupStreet');
    assert.strictEqual(mapServerBookingErrorField('dropoffAddress'), 'dropoffStreet');
    assert.strictEqual(mapServerBookingErrorField('estimatedVolume'), 'volume');
    assert.strictEqual(mapServerBookingErrorField('phone'), 'phone');
  });
});
