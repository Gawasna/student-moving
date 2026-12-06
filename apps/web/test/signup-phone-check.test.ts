import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { JSDOM } from 'jsdom';

const cssStubLoader = `data:text/javascript,${encodeURIComponent(
  'export async function load(url, context, nextLoad) { if (url.endsWith(".css")) { return { format: "module", shortCircuit: true, source: "export default new Proxy({}, { get: (_, prop) => String(prop) });" }; } return nextLoad(url, context); }'
)}`;
register(cssStubLoader);

import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { authService } from '../src/services/auth.service';
import type { SignupPageProps } from '../src/routes/signup/SignupPage';
import type { LoginPageProps } from '../src/routes/login/LoginPage';
import { setupWebTestEnvironment } from './setup';

let createRoot: typeof import('react-dom/client').createRoot;
let SignupPage: React.FC<SignupPageProps>;
let LoginPage: React.FC<LoginPageProps>;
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
    HTMLButtonElement: dom.window.HTMLButtonElement,
    HTMLSelectElement: dom.window.HTMLSelectElement,
    HTMLFormElement: dom.window.HTMLFormElement,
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
      }) as MediaQueryList;
  }

  if (!dom.window.scrollTo) {
    dom.window.scrollTo = () => {};
  }

  container = dom.window.document.getElementById('root') as HTMLDivElement;
  if (createRoot) {
    root = createRoot(container);
  }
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

function setInputValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    dom.window.HTMLInputElement.prototype,
    'value'
  )?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
}

describe('Signup Real-time Phone Bloom Check & Login Prefill', () => {
  before(async () => {
    setupWebTestEnvironment();
    setupJsdom('http://localhost:3000/');
    const reactDomClient = await import('react-dom/client');
    createRoot = reactDomClient.createRoot;
    const signupMod = await import('../src/routes/signup/SignupPage');
    SignupPage = signupMod.SignupPage;
    const loginMod = await import('../src/routes/login/LoginPage');
    LoginPage = loginMod.LoginPage;
    const appMod = await import('../src/App');
    App = appMod.App;
    teardownJsdom();
  });

  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: true,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    teardownJsdom();
  });

  describe('1. authService.checkPhoneAvailability', () => {
    it('calls GET /api/v1/auth/check-phone and returns registered status when phone exists', async () => {
      const requestedUrls: string[] = [];
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        requestedUrls.push(String(input));
        return new Response(
          JSON.stringify({
            success: true,
            data: { phone: '0912345678', available: false, registered: true },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const result = await authService.checkPhoneAvailability(' 0912345678 ');
      assert.deepStrictEqual(requestedUrls, ['/api/v1/auth/check-phone?phone=0912345678']);
      assert.deepStrictEqual(result, {
        phone: '0912345678',
        available: false,
        registered: true,
      });
    });

    it('fails safe with available=true when offline or when network/server fails', async () => {
      let fetchCount = 0;
      globalThis.fetch = (async () => {
        fetchCount += 1;
        throw new Error('Network down');
      }) as typeof fetch;

      const netFailResult = await authService.checkPhoneAvailability('0912345678');
      assert.strictEqual(fetchCount, 1);
      assert.deepStrictEqual(netFailResult, {
        phone: '0912345678',
        available: true,
        registered: false,
      });

      Object.defineProperty(globalThis.navigator, 'onLine', {
        value: false,
        configurable: true,
        writable: true,
      });

      const offlineResult = await authService.checkPhoneAvailability('0912345678');
      assert.strictEqual(fetchCount, 1);
      assert.deepStrictEqual(offlineResult, {
        phone: '0912345678',
        available: true,
        registered: false,
      });
    });

    it('skips network request for invalid phone numbers', async () => {
      let fetchCount = 0;
      globalThis.fetch = (async () => {
        fetchCount += 1;
        return new Response('{}', { status: 200 });
      }) as typeof fetch;

      const result = await authService.checkPhoneAvailability('09123');
      assert.strictEqual(fetchCount, 0);
      assert.deepStrictEqual(result, {
        phone: '09123',
        available: true,
        registered: false,
      });
    });
  });

  describe('2. SignupPage real-time check & inline hint', () => {
    it('triggers check on blur for valid registered phone, shows inline message (no Alert card), and clears on edit', async () => {
      setupJsdom('http://localhost:3000/signup');
      const requestedUrls: string[] = [];
      let navigatedToPhone: string | undefined;

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url.includes('phone=0912345678')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { phone: '0912345678', available: false, registered: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: { phone: '0987654321', available: true, registered: false },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      await act(async () => {
        root?.render(
          React.createElement(SignupPage, {
            isOffline: false,
            onSuccess: () => {},
            onNavigateLogin: (phone) => {
              navigatedToPhone = phone;
            },
            onNavigateStaff: () => {},
          })
        );
      });

      const phoneInput = container.querySelector('#signup-phone') as HTMLInputElement;
      assert.ok(phoneInput, 'Expected #signup-phone input to exist');

      // Typing partial phone should not call check-phone
      await act(async () => {
        phoneInput.focus();
        setInputValue(phoneInput, '09123');
      });
      assert.strictEqual(requestedUrls.length, 0);

      // Typing full registered phone and blurring triggers check
      await act(async () => {
        setInputValue(phoneInput, '0912345678');
      });
      await act(async () => {
        phoneInput.blur();
        await new Promise((r) => setTimeout(r, 0));
      });

      assert.strictEqual(requestedUrls.length, 1);
      assert.ok(requestedUrls[0].includes('/api/v1/auth/check-phone?phone=0912345678'));

      const hint = container.querySelector('[data-testid="phone-duplicate-hint"]');
      assert.ok(hint, 'Expected inline duplicate-phone hint below phone field');
      assert.ok(hint.textContent?.includes('Số điện thoại này đã được đăng ký.'));
      assert.strictEqual(container.querySelector('.ant-alert'), null, 'Must not render an AntD Alert box');

      // Clicking the inline login link passes the phone number
      const loginBtn = hint.querySelector('button') as HTMLButtonElement;
      assert.ok(loginBtn, 'Expected inline login button inside hint');
      await act(async () => {
        loginBtn.click();
      });
      assert.strictEqual(navigatedToPhone, '0912345678');

      // Editing phone number clears the duplicate-phone hint immediately
      await act(async () => {
        setInputValue(phoneInput, '0987654321');
      });
      assert.strictEqual(container.querySelector('[data-testid="phone-duplicate-hint"]'), null);
    });
  });

  describe('3. LoginPage & App URL ?phone=... prefill integration', () => {
    it('prefills phone on LoginPage when ?phone=... is present in URL', async () => {
      setupJsdom('http://localhost:3000/login?phone=0912345678');

      await act(async () => {
        root?.render(
          React.createElement(LoginPage, {
            isOffline: false,
            onSuccess: () => {},
            onNavigateSignup: () => {},
            onNavigateStaff: () => {},
          })
        );
      });

      const loginPhoneInput = container.querySelector('#login-phone') as HTMLInputElement;
      assert.ok(loginPhoneInput, 'Expected #login-phone input to exist');
      assert.strictEqual(loginPhoneInput.value, '0912345678');
    });

    it('navigates from /signup inline hint to /login?phone=... with prefilled phone in App', async () => {
      setupJsdom('http://localhost:3000/signup');

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/v1/auth/check-phone')) {
          return new Response(
            JSON.stringify({
              success: true,
              data: { phone: '0912345678', available: false, registered: true },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify({ success: true, data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      await act(async () => {
        root?.render(React.createElement(App));
      });

      const signupPhoneInput = container.querySelector('#signup-phone') as HTMLInputElement;
      assert.ok(signupPhoneInput, 'Expected #signup-phone input on /signup');

      await act(async () => {
        signupPhoneInput.focus();
        setInputValue(signupPhoneInput, '0912345678');
      });
      await act(async () => {
        signupPhoneInput.blur();
        await new Promise((r) => setTimeout(r, 0));
      });

      const hint = container.querySelector('[data-testid="phone-duplicate-hint"]');
      assert.ok(hint, 'Expected inline duplicate-phone hint');

      const loginLinkBtn = hint.querySelector('button') as HTMLButtonElement;
      await act(async () => {
        loginLinkBtn.click();
      });

      assert.strictEqual(dom.window.location.pathname, '/login');
      assert.strictEqual(
        new URLSearchParams(dom.window.location.search).get('phone'),
        '0912345678'
      );

      const loginPhoneInput = container.querySelector('#login-phone') as HTMLInputElement;
      assert.ok(loginPhoneInput, 'Expected #login-phone input after navigating to /login');
      assert.strictEqual(loginPhoneInput.value, '0912345678');
    });
  });
});
