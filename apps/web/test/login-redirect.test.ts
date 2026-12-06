import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { authService } from '../src/services/auth.service';
import { resolveCustomerRouteGuard } from '../src/routes/bookingAuthGuard';

/**
 * Feature Test: Customer Login Redirect & Security Boundaries
 * Ownership: apps/web
 * Traceability: contracts/CONTRACT-AUTH-LOGIN.md (Section 13: Redirect Architecture & AC-LI-10)
 */
describe('Frontend Feature: Login Redirect Boundaries', () => {
  it('should safely fall back to "/booking" when redirect parameter is missing, null, or empty', () => {
    assert.strictEqual(authService.validateRedirect(null), '/booking');
    assert.strictEqual(authService.validateRedirect(undefined), '/booking');
    assert.strictEqual(authService.validateRedirect(''), '/booking');
    assert.strictEqual(authService.validateRedirect('   '), '/booking');
  });

  it('should accept valid internal application routes and query strings', () => {
    assert.strictEqual(authService.validateRedirect('/booking'), '/booking');
    assert.strictEqual(authService.validateRedirect('/booking?step=2'), '/booking?step=2');
    assert.strictEqual(authService.validateRedirect('/profile'), '/profile');
    assert.strictEqual(authService.validateRedirect('/services'), '/services');
    assert.strictEqual(authService.validateRedirect('/pricing'), '/pricing');
  });

  it('should strictly reject external absolute URLs (anti open-redirect phishing)', () => {
    const maliciousUrls = [
      'https://evil-attacker.com',
      'http://phishing-site.org/steal-creds',
      'https://google.com',
      'ftp://fake-server.com',
    ];

    for (const url of maliciousUrls) {
      assert.strictEqual(
        authService.validateRedirect(url),
        '/booking',
        `Expected external URL ${url} to be neutralized to /booking`
      );
    }
  });

  it('should strictly reject protocol-relative URLs (e.g. "//evil.com") and backslash evasion attempts', () => {
    const evasionVectors = [
      '//evil.com',
      '//evil.com/phish',
      '///evil.com',
      '\\evil.com',
      '/\\evil.com',
    ];

    for (const vector of evasionVectors) {
      assert.strictEqual(
        authService.validateRedirect(vector),
        '/booking',
        `Expected evasion vector ${vector} to be neutralized to /booking`
      );
    }
  });
});

describe('Frontend Feature: Login Route Default Redirect', () => {
  it('defaults to "/" when visiting /login or public routes without an explicit redirect param', () => {
    assert.deepStrictEqual(resolveCustomerRouteGuard('/login', '', false), {
      nav: 'login',
      redirectUrl: '/',
      bookingId: null,
    });
    assert.deepStrictEqual(resolveCustomerRouteGuard('/', '', false), {
      nav: 'home',
      redirectUrl: '/',
      bookingId: null,
    });
    assert.deepStrictEqual(resolveCustomerRouteGuard('/services', '', false), {
      nav: 'services',
      redirectUrl: '/',
      bookingId: null,
    });
    assert.deepStrictEqual(resolveCustomerRouteGuard('/pricing', '', false), {
      nav: 'pricing',
      redirectUrl: '/',
      bookingId: null,
    });
  });

  it('preserves explicit redirect param on /login and protected-route bounces', () => {
    assert.deepStrictEqual(resolveCustomerRouteGuard('/login', '?redirect=%2Fbooking', false), {
      nav: 'login',
      redirectUrl: '/booking',
      bookingId: null,
    });
    assert.deepStrictEqual(resolveCustomerRouteGuard('/booking', '', false), {
      nav: 'login',
      redirectUrl: '/booking',
      bookingId: null,
    });
  });
});
