import { describe, it, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { JSDOM } from 'jsdom';

const cssStubLoader = `data:text/javascript,${encodeURIComponent(
  'export async function load(url, context, nextLoad) { if (url.endsWith(".css")) { return { format: "module", shortCircuit: true, source: "export default new Proxy({}, { get: (_, prop) => String(prop) });" }; } return nextLoad(url, context); }'
)}`;
register(cssStubLoader);

import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { authService, CustomerSession, StaffSession } from '../src/services/auth.service';
import { authFetch } from '../src/services/http';
import { bookingService } from '../src/services/booking.service';
import { setupWebTestEnvironment } from './setup';

let App: React.FC;
let disconnectRealtimeSocket: () => void;
let localDb: { close: () => Promise<void> };

setupWebTestEnvironment();

let dom: JSDOM | null = null;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

const originalFetch = globalThis.fetch;
const originalOnLineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');

let jwtCounter = 0;
function createJwt(expOffsetSeconds: number): string {
  jwtCounter += 1;
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = Buffer.from(
    JSON.stringify({ sub: 'user-1', jti: `tok-${jwtCounter}`, exp })
  ).toString('base64url');
  return `${header}.${payload}.sig`;
}

function setNavigatorOnline(online: boolean): void {
  Object.defineProperty(globalThis.navigator, 'onLine', {
    configurable: true,
    get: () => online,
  });
}

function setupJsdom(initialUrl = 'http://localhost:3000/'): void {
  if (dom) {
    dom.window.close();
  }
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
    ShadowRoot: dom.window.ShadowRoot,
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
      }) as unknown as MediaQueryList;
  }

  container = dom.window.document.getElementById('root') as HTMLDivElement;
}

async function flushUi(ms = 40): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe('Auth Token Refresh & authFetch Synchronization', () => {
  beforeEach(async () => {
    if (!App) {
      ({ App } = await import('../src/App'));
      ({ disconnectRealtimeSocket } = await import('../src/features/chat/chat.service'));
      ({ localDb } = await import('../src/services/db'));
    }
    globalThis.localStorage.clear();
    setNavigatorOnline(true);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    if (disconnectRealtimeSocket) {
      disconnectRealtimeSocket();
    }
    if (dom) {
      dom.window.close();
      dom = null;
    }
    container = null;
    globalThis.fetch = originalFetch;
    if (originalOnLineDescriptor) {
      Object.defineProperty(Navigator.prototype, 'onLine', originalOnLineDescriptor);
    }
    globalThis.localStorage.clear();
  });

  after(async () => {
    if (localDb) {
      await localDb.close();
    }
  });

  it('pre-emptively refreshes an expiring customer token before sending the main API request', async () => {
    const expiringToken = createJwt(20); // < 60s leeway
    const freshToken = createJwt(3600);
    const session: CustomerSession = {
      token: expiringToken,
      refreshToken: 'refresh-cust-1',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Nguyễn Văn A',
        createdAt: new Date().toISOString(),
      },
    };
    authService.setSession(session);

    const calls: Array<{ url: string; authHeader: string | null }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({ url, authHeader: headers.get('Authorization') });

      if (url === '/api/v1/auth/refresh') {
        return new Response(
          JSON.stringify({
            success: true,
            data: { token: freshToken, refreshToken: 'refresh-cust-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const res = await authFetch('/api/bookings', { actor: 'customer' });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(calls.length, 2);
    assert.strictEqual(calls[0].url, '/api/v1/auth/refresh');
    assert.strictEqual(calls[1].url, '/api/bookings');
    assert.strictEqual(calls[1].authHeader, `Bearer ${freshToken}`);
    assert.strictEqual(authService.getSession()?.token, freshToken);
  });

  it('retries once with a refreshed token when backend returns 401 and preserves session', async () => {
    const validButRejectedToken = createJwt(3600);
    const freshToken = createJwt(3600);
    authService.setSession({
      token: validButRejectedToken,
      refreshToken: 'refresh-cust-1',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Nguyễn Văn A',
        createdAt: new Date().toISOString(),
      },
    });

    let bookingCalls = 0;
    let refreshCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url === '/api/v1/auth/refresh') {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: { token: freshToken, refreshToken: 'refresh-cust-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/bookings') {
        bookingCalls += 1;
        if (authHeader === `Bearer ${validButRejectedToken}`) {
          return new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED' } }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (authHeader === `Bearer ${freshToken}`) {
          return new Response(JSON.stringify({ success: true, data: [{ id: 'b-1' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    const result = await bookingService.listMyBookings();
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data?.length, 1);
    assert.strictEqual(refreshCalls, 1);
    assert.strictEqual(bookingCalls, 2);
    assert.strictEqual(authService.getSession()?.token, freshToken);
  });

  it('deduplicates concurrent 401 refreshes so /api/v1/auth/refresh is called only once', async () => {
    const oldToken = createJwt(3600);
    const freshToken = createJwt(3600);
    authService.setStaffSession({
      token: oldToken,
      refreshToken: 'refresh-staff-1',
      staff: {
        id: 'staff-1',
        phone: '0988000111',
        displayName: 'Lê Văn Cường',
        role: 'STAFF',
        status: 'ACTIVE',
      },
    });

    let refreshCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url === '/api/v1/auth/refresh') {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return new Response(
          JSON.stringify({
            success: true,
            data: { token: freshToken, refreshToken: 'refresh-staff-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (authHeader === `Bearer ${oldToken}`) {
        return new Response(JSON.stringify({ success: false }), { status: 401 });
      }
      if (authHeader === `Bearer ${freshToken}`) {
        return new Response(JSON.stringify({ success: true, url }), { status: 200 });
      }
      return new Response('Unauthorized', { status: 401 });
    }) as typeof fetch;

    const [r1, r2, r3] = await Promise.all([
      authFetch('/api/jobs', { actor: 'staff' }),
      authFetch('/api/bookings', { actor: 'staff' }),
      authFetch('/api/v1/presence/stats', { actor: 'staff' }),
    ]);

    assert.strictEqual(r1.status, 200);
    assert.strictEqual(r2.status, 200);
    assert.strictEqual(r3.status, 200);
    assert.strictEqual(refreshCalls, 1);
    assert.strictEqual(authService.getStaffSession()?.token, freshToken);
  });

  it('clears session and notifies subscribers when refresh returns 401', async () => {
    const oldToken = createJwt(3600);
    authService.setSession({
      token: oldToken,
      refreshToken: 'revoked-refresh-token',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Nguyễn Văn A',
        createdAt: new Date().toISOString(),
      },
    });

    let notifications = 0;
    const unsubscribe = authService.subscribe(() => {
      notifications += 1;
    });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/v1/auth/refresh') {
        return new Response(JSON.stringify({ success: false }), { status: 401 });
      }
      return new Response(JSON.stringify({ success: false }), { status: 401 });
    }) as typeof fetch;

    const res = await authFetch('/api/bookings', { actor: 'customer' });
    unsubscribe();

    assert.strictEqual(res.status, 401);
    assert.strictEqual(authService.getSession(), null);
    assert.ok(notifications >= 1);
  });

  it('keeps cached session when offline and token is expired', async () => {
    const expiredToken = createJwt(-300);
    authService.setSession({
      token: expiredToken,
      refreshToken: 'refresh-cust-1',
      customer: {
        id: 'cust-1',
        phone: '0901234567',
        displayName: 'Nguyễn Văn A',
        createdAt: new Date().toISOString(),
      },
    });

    setNavigatorOnline(false);
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response('offline', { status: 503 });
    }) as typeof fetch;

    const res = await authFetch('/api/bookings', { actor: 'customer' });
    assert.strictEqual(res.status, 401);
    assert.strictEqual(fetchCalled, false);
    assert.ok(authService.getSession() !== null);
  });

  it('synchronizes refreshed token and session updates into mounted <App /> without reload', async () => {
    setupJsdom('http://localhost:3000/staff');

    const expiringStaffToken = createJwt(15);
    const freshStaffToken = createJwt(3600);
    const staffSession: StaffSession = {
      token: expiringStaffToken,
      refreshToken: 'refresh-staff-1',
      staff: {
        id: 'coord-1',
        phone: '0988000999',
        displayName: 'Điều phối A',
        role: 'COORDINATOR',
        status: 'ACTIVE',
      },
    };
    authService.setStaffSession(staffSession);

    const jobFetchAuthHeaders: Array<string | null> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');

      if (url === '/api/v1/auth/refresh') {
        return new Response(
          JSON.stringify({
            success: true,
            data: { token: freshStaffToken, refreshToken: 'refresh-staff-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/v1/auth/me') {
        return new Response(
          JSON.stringify({
            success: true,
            data: { role: 'coordinator', user: staffSession.staff },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.startsWith('/api/jobs')) {
        jobFetchAuthHeaders.push(authHeader);
        return new Response(JSON.stringify({ success: true, data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    root = createRoot(container!);
    await act(async () => {
      root!.render(React.createElement(App));
    });
    await flushUi(80);

    // App's loadStaffJobs + verifySession ran and refreshed the expiring token automatically
    assert.strictEqual(authService.getStaffSession()?.token, freshStaffToken);
    assert.ok(jobFetchAuthHeaders.includes(`Bearer ${freshStaffToken}`));

    // Now simulate a session clear (e.g. refresh revoked) and verify App UI reacts immediately without reload
    await act(async () => {
      authService.clearStaffSession();
    });
    await flushUi(40);

    assert.strictEqual(authService.getStaffSession(), null);
    assert.ok(!dom!.window.document.body.textContent?.includes('Điều phối A'));
  });
});
