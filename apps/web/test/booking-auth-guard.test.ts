import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { JSDOM } from 'jsdom';

const cssStubLoader = `data:text/javascript,${encodeURIComponent(
  'export async function load(url, context, nextLoad) { if (url.endsWith(".css")) { return { format: "module", shortCircuit: true, source: "export default new Proxy({}, { get: (_, prop) => String(prop) });" }; } return nextLoad(url, context); }'
)}`;
register(cssStubLoader);

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { authService } from '../src/services/auth.service';
import { bookingService } from '../src/services/booking.service';
import {
  buildLoginRedirectPath,
  isCustomerProtectedNav,
  isCustomerProtectedPath,
  isStaffPortalNav,
  resolveCustomerRouteGuard,
  resolveStaffPortalRouteGuard,
} from '../src/routes/bookingAuthGuard';
import type { CustomerBookingPageProps } from '../src/features/customer/CustomerBookingPage';
import { setupWebTestEnvironment } from './setup';

let CustomerBookingPage: React.FC<CustomerBookingPageProps>;
let App: React.FC;

setupWebTestEnvironment();

let dom: JSDOM;
let root: Root | null = null;
let container: HTMLDivElement;

const originalFetch = globalThis.fetch;

function setupJsdom(initialUrl = 'http://localhost:3000/'): void {
  dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: initialUrl,
  });

  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    Element: dom.window.Element,
    SVGElement: dom.window.SVGElement,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLFormElement: dom.window.HTMLFormElement,
    Node: dom.window.Node,
    Event: dom.window.Event,
    MouseEvent: dom.window.MouseEvent,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  if (!dom.window.matchMedia) {
    dom.window.matchMedia = () =>
      ({
        matches: false,
        media: '',
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }

  if (!dom.window.scrollTo) {
    dom.window.scrollTo = () => {};
  }

  container = dom.window.document.getElementById('root') as HTMLDivElement;
  root = createRoot(container);
}

function teardownJsdom(): void {
  if (root) {
    act(() => {
      root?.unmount();
    });
    root = null;
  }
  dom?.window.close();
}

function setValidCustomerSession(): void {
  authService.setSession({
    token: 'valid-customer-jwt',
    customer: {
      id: 'cust-auth-1',
      phone: '0901234567',
      displayName: 'Nguyen Van An',
      createdAt: new Date().toISOString(),
    },
  });
}

describe('Booking Auth Guard (Route, CTA, Form & Service)', () => {
  before(async () => {
    setupWebTestEnvironment();
    const bookingMod = await import('../src/features/customer/CustomerBookingPage');
    CustomerBookingPage = bookingMod.CustomerBookingPage;
    const appMod = await import('../src/App');
    App = appMod.App;
  });

  beforeEach(() => {
    localStorage.clear();
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    teardownJsdom();
    localStorage.clear();
    globalThis.fetch = originalFetch;
  });

  describe('1. Route Guard Logic', () => {
    it('redirects unauthenticated access on /booking (and preserves query params) to login', () => {
      assert.equal(isCustomerProtectedNav('customer'), true);
      assert.equal(isCustomerProtectedPath('/booking'), true);
      assert.equal(buildLoginRedirectPath('/booking?package=std&volume=3'), '/login?redirect=%2Fbooking%3Fpackage%3Dstd%26volume%3D3');

      const res = resolveCustomerRouteGuard('/booking', '?package=std&volume=3', false);
      assert.equal(res.nav, 'login');
      assert.equal(res.redirectUrl, '/booking?package=std&volume=3');
      assert.equal(res.bookingId, null);
    });

    it('allows authenticated access on /booking', () => {
      const res = resolveCustomerRouteGuard('/booking', '?package=std', true);
      assert.equal(res.nav, 'customer');
      assert.equal(res.redirectUrl, '/booking?package=std');
    });

    it('keeps public routes accessible without authentication and defaults redirect to /', () => {
      const home = resolveCustomerRouteGuard('/', '', false);
      assert.equal(home.nav, 'home');
      assert.equal(home.redirectUrl, '/');

      const services = resolveCustomerRouteGuard('/services', '', false);
      assert.equal(services.nav, 'services');
      assert.equal(services.redirectUrl, '/');

      const pricing = resolveCustomerRouteGuard('/pricing', '', false);
      assert.equal(pricing.nav, 'pricing');
      assert.equal(pricing.redirectUrl, '/');

      const directLogin = resolveCustomerRouteGuard('/login', '', false);
      assert.equal(directLogin.nav, 'login');
      assert.equal(directLogin.redirectUrl, '/');

      const redirectedLogin = resolveCustomerRouteGuard('/login', '?redirect=%2Fbooking', false);
      assert.equal(redirectedLogin.nav, 'login');
      assert.equal(redirectedLogin.redirectUrl, '/booking');
    });

    it('enforces strict role-based redirects for /staff-login, /staff, and /coordinator', () => {
      assert.equal(isStaffPortalNav('staff-login'), true);
      assert.equal(isStaffPortalNav('staff'), true);
      assert.equal(isStaffPortalNav('coordinator'), true);
      assert.equal(isStaffPortalNav('home'), false);

      assert.equal(resolveCustomerRouteGuard('/staff-login', '', false).nav, 'staff-login');
      assert.equal(resolveCustomerRouteGuard('/staff', '', false).nav, 'staff');
      assert.equal(resolveCustomerRouteGuard('/coordinator', '', false).nav, 'coordinator');

      // Unauthenticated: /staff -> /staff-login?role=staff, /coordinator -> /staff-login?role=coordinator
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/staff', '', null), {
        nav: 'staff-login',
        path: '/staff-login?role=staff',
        roleParam: 'staff',
        shouldReplaceUrl: true,
      });
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/coordinator', '', null), {
        nav: 'staff-login',
        path: '/staff-login?role=coordinator',
        roleParam: 'coordinator',
        shouldReplaceUrl: true,
      });
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/staff-login', '?role=coordinator', null), {
        nav: 'staff-login',
        path: '/staff-login?role=coordinator',
        roleParam: 'coordinator',
        shouldReplaceUrl: false,
      });

      // Authenticated STAFF: strictly /staff
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/coordinator', '', 'STAFF'), {
        nav: 'staff',
        path: '/staff',
        roleParam: null,
        shouldReplaceUrl: true,
      });
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/staff-login', '?role=coordinator', 'STAFF'), {
        nav: 'staff',
        path: '/staff',
        roleParam: null,
        shouldReplaceUrl: true,
      });
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/staff', '', 'STAFF'), {
        nav: 'staff',
        path: '/staff',
        roleParam: null,
        shouldReplaceUrl: false,
      });

      // Authenticated COORDINATOR: strictly /coordinator
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/staff', '', 'COORDINATOR'), {
        nav: 'coordinator',
        path: '/coordinator',
        roleParam: null,
        shouldReplaceUrl: true,
      });
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/staff-login', '?role=staff', 'COORDINATOR'), {
        nav: 'coordinator',
        path: '/coordinator',
        roleParam: null,
        shouldReplaceUrl: true,
      });
      assert.deepStrictEqual(resolveStaffPortalRouteGuard('/coordinator', '', 'COORDINATOR'), {
        nav: 'coordinator',
        path: '/coordinator',
        roleParam: null,
        shouldReplaceUrl: false,
      });

      assert.equal(resolveStaffPortalRouteGuard('/booking', '', 'COORDINATOR'), null);
    });
  });

  describe('2. Service Guard (bookingService.createBooking)', () => {
    it('blocks createBooking when unauthenticated without issuing network request', async () => {
      let fetchCalled = false;
      globalThis.fetch = (async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;

      const res = await bookingService.createBooking({
        pickupAddress: 'A',
        dropoffAddress: 'B',
        estimatedVolume: 3,
        preferredTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
        phone: '0901234567',
      });

      assert.equal(fetchCalled, false);
      assert.equal(res.success, false);
      assert.equal(res.error?.code, 'AUTH_REQUIRED');
      assert.equal(res.error?.unauthorized, true);
      assert.equal(res.error?.statusCode, 401);
    });

    it('clears session and marks unauthorized when server responds 401', async () => {
      setValidCustomerSession();
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
          status: 401,
        })) as typeof fetch;

      const res = await bookingService.createBooking({
        pickupAddress: 'A',
        dropoffAddress: 'B',
        estimatedVolume: 3,
        preferredTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
        phone: '0901234567',
      });

      assert.equal(res.success, false);
      assert.equal(res.error?.unauthorized, true);
      assert.equal(authService.getSession(), null);
    });
  });

  describe('3. CustomerBookingPage UI & Handler Guards', () => {
    it('does not render submittable booking form when rendered directly while unauthenticated', () => {
      setupJsdom('http://localhost:3000/booking');
      let loginNavigated = false;

      act(() => {
        root!.render(
          React.createElement(CustomerBookingPage, {
            isOffline: false,
            onNavigateLogin: () => {
              loginNavigated = true;
            },
          })
        );
      });

      const form = container.querySelector('form');
      assert.equal(form, null, 'Unauthenticated CustomerBookingPage must not render a booking form');
      assert.ok(container.textContent?.includes('Yêu cầu đăng nhập'));

      const loginBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Đăng nhập để đặt dịch vụ')
      );
      assert.ok(loginBtn, 'Expected login CTA button in blocked state');

      act(() => {
        loginBtn!.click();
      });
      assert.equal(loginNavigated, true);
    });

    it('blocks form submission at handler level if session disappears before submit', async () => {
      setValidCustomerSession();
      setupJsdom('http://localhost:3000/booking');
      let unauthorizedCalled = false;
      let fetchCalled = false;

      globalThis.fetch = (async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;

      act(() => {
        root!.render(
          React.createElement(CustomerBookingPage, {
            isOffline: false,
            onUnauthorized: () => {
              unauthorizedCalled = true;
            },
          })
        );
      });

      const form = container.querySelector('form');
      assert.ok(form, 'Authenticated CustomerBookingPage must render the booking form');

      // Simulate session cleared/expired while form is open
      authService.clearSession();

      await act(async () => {
        form!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
      });

      assert.equal(fetchCalled, false, 'Must not call API when session is missing at submit time');
      assert.equal(unauthorizedCalled, true, 'Must trigger onUnauthorized callback');
      assert.equal(container.querySelector('form'), null, 'Form must be unmounted/blocked once session is missing');
      assert.ok(
        container.textContent?.includes('Yêu cầu đăng nhập') ||
          container.textContent?.includes('Vui lòng đăng nhập tài khoản khách hàng')
      );
    });

    it('allows authenticated user to submit booking form normally', async () => {
      setValidCustomerSession();
      setupJsdom('http://localhost:3000/booking');

      let capturedAuthHeader = '';
      globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
        const headers = (init?.headers || {}) as Record<string, string>;
        capturedAuthHeader = headers.Authorization || '';
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'booking-created-1',
              customerId: 'cust-auth-1',
              pickupAddress: 'KTX Khu A',
              dropoffAddress: '123 Vo Van Ngan',
              estimatedVolume: 3.5,
              preferredTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
              status: 'CREATED',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 201 }
        );
      }) as typeof fetch;

      act(() => {
        root!.render(
          React.createElement(CustomerBookingPage, {
            isOffline: false,
          })
        );
      });

      const form = container.querySelector('form');
      assert.ok(form, 'Authenticated user should see the booking form');

      await act(async () => {
        form!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
      });

      assert.equal(capturedAuthHeader, 'Bearer valid-customer-jwt');
      assert.ok(
        container.textContent?.includes('Đặt Dịch Vụ Thành Công') ||
          container.textContent?.includes('booking-created-1'),
        'Expected booking success card after authenticated submission'
      );
    });
  });

  describe('4. App Routing & CTA Integration', () => {
    it('redirects direct /booking visit while logged out to /login?redirect=%2Fbooking', () => {
      setupJsdom('http://localhost:3000/booking');

      act(() => {
        root!.render(React.createElement(App));
      });

      assert.equal(dom.window.location.pathname, '/login');
      assert.equal(dom.window.location.search, '?redirect=%2Fbooking');
      assert.ok(container.textContent?.includes('ĐĂNG NHẬP'));
      assert.equal(container.querySelector('#booking-pickup-street'), null);
    });

    it('redirects booking CTA click on HomePage while logged out to /login?redirect=%2Fbooking', () => {
      setupJsdom('http://localhost:3000/');

      act(() => {
        root!.render(React.createElement(App));
      });

      const ctaButton = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === 'Đặt Dịch Vụ'
      );
      assert.ok(ctaButton, 'Expected hero booking CTA button on HomePage');

      act(() => {
        ctaButton!.click();
      });

      assert.equal(dom.window.location.pathname, '/login');
      assert.equal(dom.window.location.search, '?redirect=%2Fbooking');
      assert.ok(container.textContent?.includes('ĐĂNG NHẬP'));
      assert.equal(container.querySelector('#booking-pickup-street'), null);
    });

    it('direct /login visit and clicking Login from / do not attach ?redirect=%2Fbooking and redirect to / after login', async () => {
      setupJsdom('http://localhost:3000/');

      act(() => {
        root!.render(React.createElement(App));
      });

      const loginNavBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.trim() === 'Đăng nhập'
      );
      assert.ok(loginNavBtn, 'Expected Đăng nhập button in CustomerShell');

      act(() => {
        loginNavBtn!.click();
      });

      assert.equal(dom.window.location.pathname, '/login');
      assert.equal(dom.window.location.search, '');
      assert.ok(container.textContent?.includes('ĐĂNG NHẬP'));

      // Verify direct /login visit with an authenticated session resolves to / (not /booking)
      teardownJsdom();
      setValidCustomerSession();
      setupJsdom('http://localhost:3000/login');

      await act(async () => {
        root!.render(React.createElement(App));
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

      assert.equal(dom.window.location.pathname, '/');
      assert.equal(container.querySelector('#booking-pickup-street'), null);

      // Verify explicit /login?redirect=%2Fbooking still resolves to /booking
      teardownJsdom();
      setupJsdom('http://localhost:3000/login?redirect=%2Fbooking');

      await act(async () => {
        root!.render(React.createElement(App));
        await new Promise((resolve) => setTimeout(resolve, 20));
      });

      assert.equal(dom.window.location.pathname, '/booking');
    });
  });
});
