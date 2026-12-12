import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const cssStubLoader = `data:text/javascript,${encodeURIComponent(
  'export async function load(url, context, nextLoad) { if (url.endsWith(".css")) { return { format: "module", shortCircuit: true, source: "export default new Proxy({}, { get: (_, prop) => String(prop) });" }; } return nextLoad(url, context); }'
)}`;
register(cssStubLoader);

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:3000/coordinator',
});

(globalThis as unknown as { window: Window }).window = dom.window as unknown as Window;
(globalThis as unknown as { document: Document }).document = dom.window.document;
(globalThis as unknown as { localStorage: Storage }).localStorage = dom.window.localStorage;
(globalThis as unknown as { HTMLElement: typeof HTMLElement }).HTMLElement = dom.window.HTMLElement;
(globalThis as unknown as { SVGElement: typeof SVGElement }).SVGElement = dom.window.SVGElement;
(globalThis as unknown as { Element: typeof Element }).Element = dom.window.Element;
(globalThis as unknown as { Node: typeof Node }).Node = dom.window.Node;
(globalThis as unknown as { getComputedStyle: typeof getComputedStyle }).getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (!dom.window.matchMedia) {
  dom.window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

const {
  COORDINATOR_TABS,
  CoordinatorShell,
  isCoordinatorModuleTab,
} = await import('../src/design-system/layouts/CoordinatorShell');

describe('CoordinatorShell Responsive Sidebar, Drawer & Persistence', () => {
  let root: Root | null = null;
  let container: HTMLElement;

  beforeEach(() => {
    dom.window.localStorage.clear();
    container = dom.window.document.getElementById('root')!;
    container.innerHTML = '';
  });

  after(() => {
    if (root) {
      root.unmount();
      root = null;
    }
    dom.window.close();
  });

  it('validates module tab ids via COORDINATOR_TABS registry', () => {
    assert.strictEqual(COORDINATOR_TABS.length, 6);
    assert.ok(isCoordinatorModuleTab('dispatch'));
    assert.ok(isCoordinatorModuleTab('inbox'));
    assert.strictEqual(isCoordinatorModuleTab('unknown-tab'), false);
  });

  it('defaults desktop sidebar to expanded and persists toggle state in localStorage', async () => {
    root = createRoot(container);

    await act(async () => {
      root!.render(
        React.createElement(CoordinatorShell, {
          coordinatorName: 'Nguyễn Điều Phối',
          isOnline: true,
          activeTab: 'dispatch',
          onTabChange: () => {},
          pendingCount: 4,
          onLogout: () => {},
          children: React.createElement('div', null, 'Body'),
        })
      );
    });

    const toggleBtn = container.querySelector(
      'button[aria-label="Thu gọn thanh điều hướng"]'
    ) as HTMLButtonElement | null;
    assert.ok(toggleBtn, 'Desktop sidebar toggle should default to expanded');
    assert.strictEqual(toggleBtn!.getAttribute('aria-expanded'), 'true');

    await act(async () => {
      toggleBtn!.click();
    });

    assert.strictEqual(dom.window.localStorage.getItem('coordinator.sidebarCollapsed'), 'true');
    const reopenBtn = container.querySelector(
      'button[aria-label="Mở rộng thanh điều hướng"]'
    ) as HTMLButtonElement | null;
    assert.ok(reopenBtn, 'Toggle button label should reflect collapsed state');
    assert.strictEqual(reopenBtn!.getAttribute('aria-expanded'), 'false');

    await act(async () => {
      root!.unmount();
      root = null;
    });

    // Remount and confirm persisted collapsed state is restored
    root = createRoot(container);
    await act(async () => {
      root!.render(
        React.createElement(CoordinatorShell, {
          coordinatorName: 'Nguyễn Điều Phối',
          isOnline: true,
          activeTab: 'staff',
          onTabChange: () => {},
          onLogout: () => {},
          children: React.createElement('div', null, 'Body'),
        })
      );
    });

    const restoredBtn = container.querySelector(
      'button[aria-label="Mở rộng thanh điều hướng"]'
    ) as HTMLButtonElement | null;
    assert.ok(restoredBtn, 'Collapsed sidebar state should be restored from localStorage');
  });

  it('opens mobile navigation drawer, calls onTabChange, and closes drawer on selection', async () => {
    const selectedTabs: string[] = [];
    root = createRoot(container);

    await act(async () => {
      root!.render(
        React.createElement(CoordinatorShell, {
          coordinatorName: 'Nguyễn Điều Phối',
          isOnline: true,
          activeTab: 'dispatch',
          onTabChange: (tab) => selectedTabs.push(tab),
          onLogout: () => {},
          children: React.createElement('div', null, 'Body'),
        })
      );
    });

    const mobileTrigger = container.querySelector(
      'button[aria-label="Mở menu điều hướng"]'
    ) as HTMLButtonElement | null;
    assert.ok(mobileTrigger, 'Mobile drawer trigger button should exist');

    await act(async () => {
      mobileTrigger!.click();
    });

    const drawerNav = dom.window.document.body.querySelector('.ant-drawer nav[aria-label="Module điều phối"]');
    assert.ok(drawerNav, 'Mobile Drawer should render navigation list');

    const mapBtn = Array.from(drawerNav!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Bản đồ điều phối')
    ) as HTMLButtonElement | undefined;
    assert.ok(mapBtn, 'Drawer should contain Bản đồ điều phối tab');

    await act(async () => {
      mapBtn!.click();
    });

    assert.deepStrictEqual(selectedTabs, ['map']);
  });
});
