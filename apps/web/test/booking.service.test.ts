import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { authService } from '../src/services/auth.service';
import { bookingService } from '../src/services/booking.service';

describe('Booking Service & Routing Guards', () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;
  const originalNavigator = globalThis.navigator;

  let store: Record<string, string> = {};

  beforeEach(() => {
    store = {};
    (globalThis as any).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {
        store = {};
      },
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true },
      configurable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    (globalThis as any).localStorage = originalLocalStorage;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  it('validateRedirect accepts /bookings and /bookings/:id while rejecting external URLs', () => {
    assert.equal(authService.validateRedirect('/bookings'), '/bookings');
    assert.equal(
      authService.validateRedirect('/bookings/c8b41e3d-7132-47e2-8921-95be4d9ec001'),
      '/bookings/c8b41e3d-7132-47e2-8921-95be4d9ec001'
    );
    assert.equal(authService.validateRedirect('//evil.com'), '/booking');
    assert.equal(authService.validateRedirect('https://evil.com'), '/booking');
  });

  it('listMyBookings attaches Bearer token and clears session on 401', async () => {
    authService.setSession({
      token: 'test-jwt-token',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Test SV',
        createdAt: new Date().toISOString(),
      },
    });

    let capturedAuthHeader = '';
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedAuthHeader = init?.headers?.Authorization || '';
      return {
        status: 401,
        ok: false,
        json: async () => ({ success: false, error: { code: 'AUTH_INVALID', message: 'Expired' } }),
      } as any;
    }) as typeof fetch;

    const res = await bookingService.listMyBookings();
    assert.equal(capturedAuthHeader, 'Bearer test-jwt-token');
    assert.equal(res.success, false);
    assert.equal(res.error?.unauthorized, true);
    assert.equal(authService.getSession(), null);
  });

  it('getBookingDetail maps 403 Forbidden properly', async () => {
    authService.setSession({
      token: 'test-jwt-token',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Test SV',
        createdAt: new Date().toISOString(),
      },
    });

    globalThis.fetch = (async () =>
      ({
        status: 403,
        ok: false,
        json: async () => ({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Khong co quyen' },
        }),
      } as any)) as typeof fetch;

    const res = await bookingService.getBookingDetail('other-id');
    assert.equal(res.success, false);
    assert.equal(res.error?.code, 'FORBIDDEN');
    assert.equal(res.error?.statusCode, 403);
  });

  it('cancelBooking posts trimmed reason and returns updated status', async () => {
    authService.setSession({
      token: 'test-jwt-token',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Test SV',
        createdAt: new Date().toISOString(),
      },
    });

    let capturedBody = '';
    globalThis.fetch = (async (_url: any, init: any) => {
      capturedBody = init?.body || '';
      return {
        status: 200,
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: 'b-1',
            status: 'CANCELLED',
            cancellationReason: 'Doi lich chuyen',
            cancelledAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        }),
      } as any;
    }) as typeof fetch;

    const res = await bookingService.cancelBooking('b-1', '  Doi lich chuyen  ');
    assert.equal(res.success, true);
    assert.equal(res.data?.status, 'CANCELLED');
    assert.equal(JSON.parse(capturedBody).reason, 'Doi lich chuyen');
  });
});
