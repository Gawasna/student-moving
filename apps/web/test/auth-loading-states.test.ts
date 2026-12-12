import { describe, it, before, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { JSDOM } from 'jsdom';

const cssStubLoader = `data:text/javascript,${encodeURIComponent(
  'export async function load(url, context, nextLoad) { if (url.endsWith(".css")) { return { format: "module", shortCircuit: true, source: "export default new Proxy({}, { get: (_, prop) => String(prop) });" }; } return nextLoad(url, context); }'
)}`;
register(cssStubLoader);

import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { authService, CustomerSession } from '../src/services/auth.service';
import type { LoginPageProps } from '../src/routes/login/LoginPage';
import type { SignupPageProps } from '../src/routes/signup/SignupPage';
import type { CustomerShellProps } from '../src/design-system/layouts/CustomerShell';
import type { CoordinatorShellProps } from '../src/design-system/layouts/CoordinatorShell';
import type { StaffFieldShellProps } from '../src/design-system/layouts/StaffFieldShell';
import { setupWebTestEnvironment } from './setup';

let createRoot: typeof import('react-dom/client').createRoot;
let LoginPage: React.FC<LoginPageProps>;
let SignupPage: React.FC<SignupPageProps>;
let CustomerShell: React.FC<CustomerShellProps>;
let CoordinatorShell: React.FC<CoordinatorShellProps>;
let StaffFieldShell: React.FC<StaffFieldShellProps>;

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
    HTMLButtonElement: dom.window.HTMLButtonElement,
    HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLFormElement: dom.window.HTMLFormElement,
    ShadowRoot: dom.window.ShadowRoot,
    Node: dom.window.Node,
    Event: dom.window.Event,
    FocusEvent: dom.window.FocusEvent,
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

  if (!dom.window.scrollTo) {
    dom.window.scrollTo = () => {};
  }

  container = dom.window.document.getElementById('root') as HTMLDivElement;
  if (createRoot) {
    root = createRoot(container);
  }
}

async function flushUi(ms = 30): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    dom.window.HTMLInputElement.prototype,
    'value'
  )?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
}

function findButtonByText(text: string, rootNode: ParentNode = dom.window.document.body): HTMLButtonElement | undefined {
  return Array.from(rootNode.querySelectorAll('button')).find(
    (btn) => btn.textContent?.includes(text) || btn.getAttribute('aria-label')?.includes(text)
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

describe('Auth Flow Loading & Transition States', () => {
  before(async () => {
    setupWebTestEnvironment();
    setupJsdom('http://localhost:3000/');
    const reactDomClient = await import('react-dom/client');
    createRoot = reactDomClient.createRoot;
    ({ LoginPage } = await import('../src/routes/login/LoginPage'));
    ({ SignupPage } = await import('../src/routes/signup/SignupPage'));
    ({ CustomerShell } = await import('../src/design-system/layouts/CustomerShell'));
    ({ CoordinatorShell } = await import('../src/design-system/layouts/CoordinatorShell'));
    ({ StaffFieldShell } = await import('../src/design-system/layouts/StaffFieldShell'));
    if (root) {
      act(() => root?.unmount());
      root = null;
    }
    dom.window.close();
  });

  beforeEach(() => {
    authService.clearSession();
    authService.clearStaffSession();
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: true,
      configurable: true,
      writable: true,
    });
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

  it('LoginPage shows friendly loading copy, disables controls, and prevents double submit', async () => {
    setupJsdom('http://localhost:3000/login');

    let fetchCount = 0;
    let resolveLogin!: (res: Response) => void;
    const pendingLogin = new Promise<Response>((resolve) => {
      resolveLogin = resolve;
    });

    globalThis.fetch = (async () => {
      fetchCount += 1;
      return pendingLogin;
    }) as typeof fetch;

    let successTarget: string | null = null;

    await act(async () => {
      root?.render(
        React.createElement(LoginPage, {
          redirect: '/booking',
          isOffline: false,
          onSuccess: (target) => {
            successTarget = target;
          },
          onNavigateSignup: () => {},
          onNavigateStaff: () => {},
        })
      );
    });

    const phoneInput = container.querySelector('#login-phone') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;
    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;

    await act(async () => {
      setInputValue(phoneInput, '0912345678');
      setInputValue(passwordInput, 'secret123');
    });

    await act(async () => {
      submitBtn.click();
    });

    assert.strictEqual(fetchCount, 1);
    assert.ok(submitBtn.textContent?.includes('Đang xác thực tài khoản...'));

    const statusEl = container.querySelector('[data-testid="login-loading-status"]');
    assert.ok(statusEl, 'Inline login loading status should be visible');
    assert.ok(statusEl.textContent?.includes('Đang xác thực tài khoản, vui lòng chờ trong giây lát...'));
    assert.ok(statusEl.querySelector('[role="status"]'), 'Inline loading status should have role="status"');

    const form = container.querySelector('form') as HTMLFormElement;
    assert.strictEqual(form.getAttribute('aria-busy'), 'true');
    assert.strictEqual(phoneInput.disabled, true);
    assert.strictEqual(passwordInput.disabled, true);
    assert.strictEqual(findButtonByText('Tạo tài khoản mới', container)?.disabled, true);
    assert.strictEqual(findButtonByText('Dành cho nhân viên', container)?.disabled, true);

    // Attempt second submit mid-flight
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.strictEqual(fetchCount, 1, 'Double submit must be ignored while login is in-flight');

    await act(async () => {
      resolveLogin(
        new Response(
          JSON.stringify({
            success: true,
            data: sampleCustomerSession,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    });
    await flushUi();

    assert.strictEqual(successTarget, null, 'Should wait briefly to show success badge before redirecting');
    assert.strictEqual(container.querySelector('[data-testid="login-loading-status"]'), null);

    const successEl = container.querySelector('[data-testid="login-success-status"]');
    assert.ok(successEl, 'Login success badge/banner should be visible before redirect');
    assert.strictEqual(successEl.getAttribute('role'), 'status');
    assert.ok(successEl.textContent?.includes('Đăng nhập thành công'));
    assert.ok(successEl.textContent?.includes('Đang chuyển hướng...'));
    assert.strictEqual(phoneInput.disabled, true);
    assert.strictEqual(passwordInput.disabled, true);
    assert.strictEqual(submitBtn.disabled, true);
    assert.strictEqual(findButtonByText('Tạo tài khoản mới', container)?.disabled, true);
    assert.strictEqual(findButtonByText('Dành cho nhân viên', container)?.disabled, true);

    await flushUi(550);
    assert.strictEqual(successTarget, '/booking');
  });

  it('SignupPage shows friendly loading copy, disables controls, and prevents double submit', async () => {
    setupJsdom('http://localhost:3000/signup');

    let signupFetchCount = 0;
    let resolveSignup!: (res: Response) => void;
    const pendingSignup = new Promise<Response>((resolve) => {
      resolveSignup = resolve;
    });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/auth/customer/signup')) {
        signupFetchCount += 1;
        return pendingSignup;
      }
      return new Response(
        JSON.stringify({ success: true, data: { phone: '0912345678', available: true, registered: false } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    let successTarget: string | null = null;

    await act(async () => {
      root?.render(
        React.createElement(SignupPage, {
          redirect: '/booking',
          isOffline: false,
          onSuccess: (target) => {
            successTarget = target;
          },
          onNavigateLogin: () => {},
          onNavigateStaff: () => {},
        })
      );
    });

    const phoneInput = container.querySelector('#signup-phone') as HTMLInputElement;
    const nameInput = container.querySelector('#signup-display-name') as HTMLInputElement;
    const passwordInput = container.querySelector('#signup-password') as HTMLInputElement;
    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;

    await act(async () => {
      setInputValue(phoneInput, '0912345678');
      setInputValue(nameInput, 'Nguyễn Văn A');
      setInputValue(passwordInput, 'secret123');
    });

    await act(async () => {
      submitBtn.click();
    });

    assert.strictEqual(signupFetchCount, 1);
    assert.ok(submitBtn.textContent?.includes('Đang tạo tài khoản...'));

    const statusEl = container.querySelector('[data-testid="signup-loading-status"]');
    assert.ok(statusEl, 'Inline signup loading status should be visible');
    assert.ok(statusEl.textContent?.includes('Đang tạo tài khoản và thiết lập phiên đăng nhập...'));
    assert.ok(statusEl.querySelector('[role="status"]'), 'Inline loading status should have role="status"');

    const form = container.querySelector('form') as HTMLFormElement;
    assert.strictEqual(form.getAttribute('aria-busy'), 'true');
    assert.strictEqual(phoneInput.disabled, true);
    assert.strictEqual(nameInput.disabled, true);
    assert.strictEqual(passwordInput.disabled, true);
    assert.strictEqual(findButtonByText('Đăng nhập ngay', container)?.disabled, true);
    assert.strictEqual(findButtonByText('Dành cho nhân viên', container)?.disabled, true);

    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.strictEqual(signupFetchCount, 1, 'Double submit must be ignored while signup is in-flight');

    await act(async () => {
      resolveSignup(
        new Response(
          JSON.stringify({
            success: true,
            data: sampleCustomerSession,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      );
    });
    await flushUi();

    assert.strictEqual(successTarget, null, 'Should wait briefly to show success badge before redirecting');
    assert.strictEqual(container.querySelector('[data-testid="signup-loading-status"]'), null);

    const successEl = container.querySelector('[data-testid="signup-success-status"]');
    assert.ok(successEl, 'Signup success badge/banner should be visible before redirect');
    assert.strictEqual(successEl.getAttribute('role'), 'status');
    assert.ok(successEl.textContent?.includes('Đăng ký thành công'));
    assert.ok(successEl.textContent?.includes('Đang chuyển hướng...'));
    assert.strictEqual(phoneInput.disabled, true);
    assert.strictEqual(nameInput.disabled, true);
    assert.strictEqual(passwordInput.disabled, true);
    assert.strictEqual(submitBtn.disabled, true);
    assert.strictEqual(findButtonByText('Đăng nhập ngay', container)?.disabled, true);
    assert.strictEqual(findButtonByText('Dành cho nhân viên', container)?.disabled, true);

    await flushUi(550);
    assert.strictEqual(successTarget, '/booking');
  });

  it('cleans up pending success redirect timers when LoginPage or SignupPage unmounts early', async () => {
    setupJsdom('http://localhost:3000/login');
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: true, data: sampleCustomerSession }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    let loginRedirected = false;
    await act(async () => {
      root?.render(
        React.createElement(LoginPage, {
          redirect: '/booking',
          isOffline: false,
          onSuccess: () => {
            loginRedirected = true;
          },
          onNavigateSignup: () => {},
          onNavigateStaff: () => {},
        })
      );
    });

    await act(async () => {
      setInputValue(container.querySelector('#login-phone') as HTMLInputElement, '0912345678');
      setInputValue(container.querySelector('#login-password') as HTMLInputElement, 'secret123');
    });
    await act(async () => {
      (container.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    });
    await flushUi();

    assert.ok(container.querySelector('[data-testid="login-success-status"]'));
    assert.strictEqual(loginRedirected, false);

    // Unmount before redirect timer fires
    await act(async () => {
      root?.unmount();
      root = null;
    });
    await flushUi(550);
    assert.strictEqual(loginRedirected, false, 'Login redirect timer must be cleared on unmount');
  });

  it('CustomerShell, CoordinatorShell, and StaffFieldShell display friendly logout loading feedback while isLoggingOut is active', async () => {
    // 1. CustomerShell
    setupJsdom('http://localhost:3000/');
    let resolveCustomerLogout!: () => void;
    const customerLogoutPromise = new Promise<void>((resolve) => {
      resolveCustomerLogout = resolve;
    });

    await act(async () => {
      root?.render(
        React.createElement(CustomerShell, {
          activeNav: 'bookings',
          onSelectNav: () => {},
          isOnline: true,
          customerSession: sampleCustomerSession,
          onLogoutCustomer: () => customerLogoutPromise,
          children: React.createElement('div', null, 'Content'),
        })
      );
    });

    await act(async () => {
      findButtonByText('Đăng xuất', container)!.click();
    });
    await flushUi();

    const customerConfirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Đăng xuất'
    );
    await act(async () => {
      customerConfirmBtns[customerConfirmBtns.length - 1]!.click();
    });

    const customerLoadingStatus = dom.window.document.body.querySelector(
      '[data-testid="confirm-dialog-loading-status"]'
    );
    assert.ok(customerLoadingStatus, 'Customer logout dialog should show loading status');
    assert.ok(customerLoadingStatus.textContent?.includes('Đang đăng xuất an toàn...'));
    assert.strictEqual(findButtonByText('Hủy bỏ', dom.window.document.body)?.disabled, true);

    await act(async () => {
      resolveCustomerLogout();
    });
    await flushUi();
    assert.strictEqual(
      dom.window.document.body.querySelector('[data-testid="confirm-dialog-loading-status"]'),
      null
    );

    // 2. CoordinatorShell
    await act(async () => {
      root?.unmount();
    });
    setupJsdom('http://localhost:3000/staff');
    let resolveCoordLogout!: () => void;
    const coordLogoutPromise = new Promise<void>((resolve) => {
      resolveCoordLogout = resolve;
    });

    await act(async () => {
      root?.render(
        React.createElement(CoordinatorShell, {
          coordinatorName: 'Trần Quốc Tuấn',
          isOnline: true,
          activeTab: 'dispatch',
          onTabChange: () => {},
          onLogout: () => coordLogoutPromise,
          children: React.createElement('div', null, 'Coord Content'),
        })
      );
    });

    const coordProfileTrigger = container.querySelector(
      'button[aria-label^="Tài khoản điều phối viên"]'
    ) as HTMLButtonElement | null;
    assert.ok(coordProfileTrigger, 'Coordinator profile trigger should exist');

    await act(async () => {
      coordProfileTrigger!.click();
    });
    await flushUi();

    const coordLogoutMenuItem = Array.from(
      dom.window.document.body.querySelectorAll('[role="menuitem"], li')
    ).find((el) => el.textContent?.includes('Đăng xuất')) as HTMLElement | undefined;
    assert.ok(coordLogoutMenuItem, 'Coordinator dropdown should contain Đăng xuất');

    await act(async () => {
      coordLogoutMenuItem!.click();
    });
    await flushUi();

    const coordConfirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Đăng xuất'
    );
    await act(async () => {
      coordConfirmBtns[coordConfirmBtns.length - 1]!.click();
    });

    const coordLoadingStatus = dom.window.document.body.querySelector(
      '[data-testid="confirm-dialog-loading-status"]'
    );
    assert.ok(coordLoadingStatus, 'Coordinator logout dialog should show loading status');
    assert.ok(coordLoadingStatus.textContent?.includes('Đang đăng xuất an toàn...'));
    assert.strictEqual(findButtonByText('Hủy bỏ', dom.window.document.body)?.disabled, true);

    await act(async () => {
      resolveCoordLogout();
    });
    await flushUi();

    // 3. StaffFieldShell
    await act(async () => {
      root?.unmount();
    });
    setupJsdom('http://localhost:3000/staff');
    let resolveStaffLogout!: () => void;
    const staffLogoutPromise = new Promise<void>((resolve) => {
      resolveStaffLogout = resolve;
    });

    await act(async () => {
      root?.render(
        React.createElement(StaffFieldShell, {
          staffName: 'Lê Văn Cường',
          isOnline: true,
          onLogout: () => staffLogoutPromise,
          children: React.createElement('div', null, 'Field Content'),
        })
      );
    });

    const menuTrigger = dom.window.document.querySelector(
      'button[aria-label="Tùy chọn nhân viên hiện trường"]'
    ) as HTMLButtonElement;
    await act(async () => {
      menuTrigger.click();
    });
    await flushUi();

    const menuLogoutItem = Array.from(
      dom.window.document.body.querySelectorAll('[role="menuitem"], li')
    ).find((el) => el.textContent?.includes('Đăng xuất')) as HTMLElement;
    await act(async () => {
      menuLogoutItem.click();
    });
    await flushUi();

    const staffConfirmBtns = Array.from(dom.window.document.body.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Đăng xuất'
    );
    await act(async () => {
      staffConfirmBtns[staffConfirmBtns.length - 1]!.click();
    });

    const staffLoadingStatus = dom.window.document.body.querySelector(
      '[data-testid="confirm-dialog-loading-status"]'
    );
    assert.ok(staffLoadingStatus, 'StaffFieldShell logout dialog should show loading status');
    assert.ok(staffLoadingStatus.textContent?.includes('Đang đăng xuất an toàn...'));
    assert.strictEqual(findButtonByText('Hủy bỏ', dom.window.document.body)?.disabled, true);

    await act(async () => {
      resolveStaffLogout();
    });
    await flushUi();
  });
});
