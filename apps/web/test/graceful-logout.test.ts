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
import type { CustomerShellProps } from '../src/design-system/layouts/CustomerShell';
import type { CoordinatorShellProps } from '../src/design-system/layouts/CoordinatorShell';
import type { StaffFieldShellProps } from '../src/design-system/layouts/StaffFieldShell';
import { setupWebTestEnvironment } from './setup';

let CustomerShell: React.FC<CustomerShellProps>;
let CoordinatorShell: React.FC<CoordinatorShellProps>;
let StaffFieldShell: React.FC<StaffFieldShellProps>;
let App: React.FC;

setupWebTestEnvironment();

let dom: JSDOM;
let root: Root | null = null;
let container: HTMLDivElement;

const originalFetch = globalThis.fetch;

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

async function flushUi(ms = 30): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function findButtonByText(text: string, rootNode: ParentNode = dom.window.document.body): HTMLButtonElement | undefined {
  return Array.from(rootNode.querySelectorAll('button')).find((btn) =>
    btn.textContent?.includes(text)
  );
}

const sampleCustomerSession: CustomerSession = {
  token: 'customer-jwt-token',
  customer: {
    id: 'cust-001',
    phone: '0901234567',
    displayName: 'Nguyễn Văn A',
    createdAt: new Date().toISOString(),
  },
};

const sampleCoordinatorSession: StaffSession = {
  token: 'coord-jwt-token',
  staff: {
    id: 'coord-001',
    phone: '0988000999',
    displayName: 'Trần Quốc Tuấn',
    role: 'COORDINATOR',
    status: 'ACTIVE',
  },
};

describe('Graceful Logout Flow', () => {
  beforeEach(async () => {
    if (!CustomerShell) {
      ({ CustomerShell } = await import('../src/design-system/layouts/CustomerShell'));
      ({ CoordinatorShell } = await import('../src/design-system/layouts/CoordinatorShell'));
      ({ StaffFieldShell } = await import('../src/design-system/layouts/StaffFieldShell'));
      ({ App } = await import('../src/App'));
    }
    authService.clearSession();
    authService.clearStaffSession();
    setupJsdom('http://localhost:3000/');
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    globalThis.fetch = originalFetch;
    authService.clearSession();
    authService.clearStaffSession();
    dom?.window.close();
  });

  after(async () => {
    const { localDb } = await import('../src/services/db');
    localDb.close();
    const handles = (process as unknown as { _getActiveHandles?: () => unknown[] })._getActiveHandles?.() || [];
    for (const h of handles) {
      if (h && h.constructor?.name === 'MessagePort' && typeof (h as { unref?: () => void }).unref === 'function') {
        (h as { unref: () => void }).unref();
      }
    }
  });

  describe('1. CustomerShell Graceful Logout', () => {
    it('opens confirmation dialog instead of immediately logging out and keeps user logged in when canceled', async () => {
      let logoutCalls = 0;
      authService.setSession(sampleCustomerSession);

      root = createRoot(container);
      await act(async () => {
        root!.render(
          React.createElement(CustomerShell, {
            activeNav: 'bookings',
            onSelectNav: () => {},
            isOnline: true,
            customerSession: sampleCustomerSession,
            onLogoutCustomer: () => {
              logoutCalls += 1;
            },
            children: React.createElement('div', null, 'Customer Content'),
          })
        );
      });

      const logoutTrigger = container.querySelector(
        'button[aria-label="Đăng xuất"]'
      ) as HTMLButtonElement | null;
      assert.ok(logoutTrigger, 'Logout button should be rendered in CustomerShell');

      await act(async () => {
        logoutTrigger!.click();
      });
      await flushUi();

      assert.strictEqual(logoutCalls, 0, 'Clicking logout must not immediately call onLogoutCustomer');
      assert.ok(
        dom.window.document.body.textContent?.includes('Xác nhận đăng xuất'),
        'Confirmation dialog title should appear'
      );

      const cancelBtn = findButtonByText('Hủy bỏ', dom.window.document.body);
      assert.ok(cancelBtn, 'Cancel button should be visible in confirmation dialog');

      await act(async () => {
        cancelBtn!.click();
      });
      await flushUi();

      assert.strictEqual(logoutCalls, 0, 'Canceling confirmation must keep user logged in');
      assert.strictEqual(authService.isAuthenticated(), true);
    });

    it('shows unsynced queue warning when pendingSyncCount > 0 and executes logout on confirm', async () => {
      let logoutCalls = 0;

      root = createRoot(container);
      await act(async () => {
        root!.render(
          React.createElement(CustomerShell, {
            activeNav: 'bookings',
            onSelectNav: () => {},
            isOnline: true,
            pendingSyncCount: 3,
            customerSession: sampleCustomerSession,
            onLogoutCustomer: async () => {
              logoutCalls += 1;
            },
            children: React.createElement('div', null, 'Customer Content'),
          })
        );
      });

      const logoutTrigger = container.querySelector(
        'button[aria-label="Đăng xuất"]'
      ) as HTMLButtonElement | null;
      assert.ok(logoutTrigger);

      await act(async () => {
        logoutTrigger!.click();
      });
      await flushUi();

      const bodyText = dom.window.document.body.textContent || '';
      assert.ok(bodyText.includes('3 thao tác chưa đồng bộ'), 'Should warn about pending sync items');
      assert.ok(bodyText.includes('Ở lại để đồng bộ'), 'Should offer stay-to-sync cancel option');

      const confirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
        (b) => b.textContent?.trim() === 'Đăng xuất'
      );
      const modalConfirmBtn = confirmBtns[confirmBtns.length - 1];
      assert.ok(modalConfirmBtn, 'Confirm logout button should be present in modal');

      await act(async () => {
        modalConfirmBtn!.click();
      });
      await flushUi();

      assert.strictEqual(logoutCalls, 1, 'Confirming dialog should execute onLogoutCustomer once');
    });
  });

  describe('2. CoordinatorShell & StaffFieldShell Graceful Logout', () => {
    it('CoordinatorShell opens ConfirmDialog with unsynced warning and guards double-click', async () => {
      let logoutCalls = 0;
      let resolveLogout!: () => void;
      const pendingPromise = new Promise<void>((resolve) => {
        resolveLogout = resolve;
      });

      root = createRoot(container);
      await act(async () => {
        root!.render(
          React.createElement(CoordinatorShell, {
            coordinatorName: sampleCoordinatorSession.staff.displayName,
            isOnline: true,
            activeTab: 'dispatch',
            onTabChange: () => {},
            pendingSyncCount: 2,
            onLogout: () => {
              logoutCalls += 1;
              return pendingPromise;
            },
            children: React.createElement('div', null, 'Coordinator Content'),
          })
        );
      });

      const profileTrigger = container.querySelector(
        'button[aria-label^="Tài khoản điều phối viên"]'
      ) as HTMLButtonElement | null;
      assert.ok(profileTrigger, 'Coordinator profile dropdown trigger should exist');

      await act(async () => {
        profileTrigger!.click();
      });
      await flushUi();

      const menuLogoutItem = Array.from(dom.window.document.body.querySelectorAll('[role="menuitem"], li')).find(
        (el) => el.textContent?.includes('Đăng xuất')
      ) as HTMLElement | undefined;
      assert.ok(menuLogoutItem, 'Dropdown menu should contain Đăng xuất item');

      await act(async () => {
        menuLogoutItem!.click();
      });
      await flushUi();

      assert.strictEqual(logoutCalls, 0);
      assert.ok(
        dom.window.document.body.textContent?.includes('2 thao tác chưa đồng bộ'),
        'CoordinatorShell should warn about pending sync items'
      );

      const confirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
        (b) => b.textContent?.trim() === 'Đăng xuất'
      );
      const modalConfirmBtn = confirmBtns[confirmBtns.length - 1];
      assert.ok(modalConfirmBtn);

      await act(async () => {
        modalConfirmBtn!.click();
        modalConfirmBtn!.click();
      });

      assert.strictEqual(logoutCalls, 1, 'Concurrent clicks while logging out must only invoke onLogout once');

      await act(async () => {
        resolveLogout();
      });
      await flushUi();
    });

    it('StaffFieldShell dropdown logout opens ConfirmDialog with pending sync and in-progress work warning', async () => {
      let logoutCalls = 0;

      root = createRoot(container);
      await act(async () => {
        root!.render(
          React.createElement(StaffFieldShell, {
            staffName: 'Lê Văn Cường',
            isOnline: false,
            pendingSyncCount: 4,
            hasInProgressWork: true,
            onLogout: () => {
              logoutCalls += 1;
            },
            children: React.createElement('div', null, 'Field Content'),
          })
        );
      });

      const menuTrigger = dom.window.document.querySelector(
        'button[aria-label="Tùy chọn nhân viên hiện trường"]'
      ) as HTMLButtonElement | null;
      assert.ok(menuTrigger, 'Field menu trigger should exist');

      await act(async () => {
        menuTrigger!.click();
      });
      await flushUi();

      const menuLogoutItem = Array.from(dom.window.document.body.querySelectorAll('[role="menuitem"], li')).find(
        (el) => el.textContent?.includes('Đăng xuất')
      ) as HTMLElement | undefined;
      assert.ok(menuLogoutItem, 'Dropdown menu should contain Đăng xuất item');

      await act(async () => {
        menuLogoutItem!.click();
      });
      await flushUi();

      assert.strictEqual(logoutCalls, 0, 'Clicking dropdown logout must open confirmation first');
      const bodyText = dom.window.document.body.textContent || '';
      assert.ok(bodyText.includes('Xác nhận đăng xuất'));
      assert.ok(bodyText.includes('4 thao tác chưa đồng bộ'));
      assert.ok(bodyText.includes('công việc chưa hoàn tất'));

      const confirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
        (b) => b.textContent?.trim() === 'Đăng xuất'
      );
      const modalConfirmBtn = confirmBtns[confirmBtns.length - 1];
      assert.ok(modalConfirmBtn);

      await act(async () => {
        modalConfirmBtn!.click();
      });
      await flushUi();

      assert.strictEqual(logoutCalls, 1);
    });
  });

  describe('3. AuthService Concurrency Guard & App Integration Teardown', () => {
    it('deduplicates concurrent authService.staffLogout() calls and clears staff session', async () => {
      let fetchCalls = 0;
      globalThis.fetch = (async () => {
        fetchCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      authService.setStaffSession(sampleCoordinatorSession);
      assert.strictEqual(authService.isStaffAuthenticated(), true);

      await Promise.all([authService.staffLogout(), authService.staffLogout()]);

      assert.strictEqual(fetchCalls, 1, 'Concurrent staffLogout calls should share one API request');
      assert.strictEqual(authService.isStaffAuthenticated(), false);
      assert.strictEqual(authService.getStaffSession(), null);
    });

    it('App integration: confirming customer logout on protected /bookings route clears session and resets route to /', async () => {
      let logoutRequestCount = 0;
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/auth/logout')) {
          logoutRequestCount += 1;
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        if (url.includes('/api/v1/auth/me')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { role: 'customer', user: sampleCustomerSession.customer },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
      }) as typeof fetch;

      setupJsdom('http://localhost:3000/bookings');
      authService.setSession(sampleCustomerSession);

      root = createRoot(container);
      await act(async () => {
        root!.render(React.createElement(App));
      });
      await flushUi(50);

      const logoutTrigger = container.querySelector(
        'button[aria-label="Đăng xuất"]'
      ) as HTMLButtonElement | null;
      assert.ok(logoutTrigger, 'Customer logout button should be rendered');

      await act(async () => {
        logoutTrigger!.click();
      });
      await flushUi();

      // Still authenticated before confirming
      assert.strictEqual(authService.isAuthenticated(), true);
      assert.strictEqual(logoutRequestCount, 0);

      const confirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
        (b) => b.textContent?.trim() === 'Đăng xuất'
      );
      const modalConfirmBtn = confirmBtns[confirmBtns.length - 1];
      assert.ok(modalConfirmBtn);

      await act(async () => {
        modalConfirmBtn!.click();
      });
      await flushUi(50);

      assert.strictEqual(logoutRequestCount, 1);
      assert.strictEqual(authService.isAuthenticated(), false);
      assert.strictEqual(dom.window.location.pathname, '/');
    });
  });
});
