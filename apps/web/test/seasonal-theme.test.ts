import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { setupWebTestEnvironment } from './setup';

const cssHook = `
export async function load(url, context, nextLoad) {
  if (url.endsWith('.css') || url.includes('.css?')) {
    return {
      format: 'module',
      shortCircuit: true,
      source: 'export default new Proxy({}, { get: (t, p) => String(p) });',
    };
  }
  return nextLoad(url, context);
}
`;
register('data:text/javascript,' + encodeURIComponent(cssHook), pathToFileURL('./'));

const ds = await import('../src/design-system/index');

describe('Seasonal Theme Integration', () => {
  before(() => {
    setupWebTestEnvironment();
  });

  it('contains 4 seasons with 5 palettes each (20 total) and valid 5-stop HEX colors', () => {
    assert.equal(ds.SEASONAL_PALETTE_CATALOG.length, 20);
    const seasons: Array<import('../src/design-system/tokens/seasonal-themes').Season> = [
      'spring',
      'summer',
      'autumn',
      'winter',
    ];
    for (const season of seasons) {
      const palettes = ds.getPalettesBySeason(season);
      assert.equal(palettes.length, 5, `Expected 5 palettes for ${season}`);
      for (const palette of palettes) {
        assert.equal(palette.stops.length, 5);
        for (const hex of palette.stops) {
          assert.match(hex, /^#[0-9A-Fa-f]{6}$/, `Invalid HEX ${hex} in ${palette.id}`);
        }
        const gradient = ds.buildSeasonalLinearGradient(palette.stops);
        assert.ok(gradient.startsWith('linear-gradient(110deg,'));
        assert.ok(gradient.includes('0%') && gradient.includes('100%'));
      }
    }
  });

  it('maps months to seasons using configured Jan-Mar / Apr-Jun / Jul-Sep / Oct-Dec ranges', () => {
    assert.equal(ds.getSeasonFromDate(new Date('2026-01-15T00:00:00Z')), 'spring');
    assert.equal(ds.getSeasonFromDate(new Date('2026-02-10T00:00:00Z')), 'spring');
    assert.equal(ds.getSeasonFromDate(new Date('2026-03-20T00:00:00Z')), 'spring');
    assert.equal(ds.getSeasonFromDate(new Date('2026-04-05T00:00:00Z')), 'summer');
    assert.equal(ds.getSeasonFromDate(new Date('2026-06-30T00:00:00Z')), 'summer');
    assert.equal(ds.getSeasonFromDate(new Date('2026-07-15T00:00:00Z')), 'autumn');
    assert.equal(ds.getSeasonFromDate(new Date('2026-09-01T00:00:00Z')), 'autumn');
    assert.equal(ds.getSeasonFromDate(new Date('2026-10-12T00:00:00Z')), 'winter');
    assert.equal(ds.getSeasonFromDate(new Date('2026-12-05T00:00:00Z')), 'winter');
  });

  it('respects usetheme boolean flag and defaults to true', () => {
    const prev = process.env.VITE_USE_THEME;
    try {
      delete process.env.VITE_USE_THEME;
      assert.equal(ds.isUseThemeEnabled(), true);

      process.env.VITE_USE_THEME = 'false';
      assert.equal(ds.isUseThemeEnabled(), false);

      process.env.VITE_USE_THEME = '0';
      assert.equal(ds.isUseThemeEnabled(), false);

      process.env.VITE_USE_THEME = 'true';
      assert.equal(ds.isUseThemeEnabled(), true);
    } finally {
      if (prev === undefined) {
        delete process.env.VITE_USE_THEME;
      } else {
        process.env.VITE_USE_THEME = prev;
      }
    }
  });

  it('resolves default seasonal palette and CSS variables when enabled, and empty when disabled', () => {
    const winterTheme = ds.resolveSeasonalTheme({
      useTheme: true,
      date: new Date('2026-12-05T00:00:00Z'),
    });
    assert.equal(winterTheme.enabled, true);
    assert.equal(winterTheme.season, 'winter');
    assert.equal(winterTheme.palette?.id, 'snowfall');
    assert.ok(winterTheme.cssVars['--ds-theme-surface-hero'].includes('linear-gradient(110deg'));
    assert.equal(winterTheme.cssVars['--ds-theme-stop-1'], '#FFFFFF');

    const disabledTheme = ds.resolveSeasonalTheme({
      useTheme: false,
      date: new Date('2026-12-05T00:00:00Z'),
    });
    assert.equal(disabledTheme.enabled, false);
    assert.equal(disabledTheme.season, null);
    assert.equal(disabledTheme.palette, null);
    assert.deepEqual(disabledTheme.cssVars, {});
  });

  it('applies seasonal theme attributes to CustomerShell and AuthEntryShell when enabled, leaving Staff/Coordinator neutral', () => {
    const springTheme = ds.resolveSeasonalTheme({
      useTheme: true,
      date: new Date('2026-02-01T00:00:00Z'),
    });
    const disabledTheme = ds.resolveSeasonalTheme({ useTheme: false });

    const customerHtml = renderToStaticMarkup(
      React.createElement(ds.CustomerShell, {
        activeNav: 'home',
        onSelectNav: () => {},
        isOnline: true,
        seasonalTheme: springTheme,
        children: React.createElement('div', null, 'Home'),
      })
    );
    assert.ok(customerHtml.includes('data-seasonal-theme="spring"'));
    assert.ok(customerHtml.includes('data-seasonal-palette="peach-blossom"'));
    assert.ok(customerHtml.includes('--ds-theme-surface-hero'));

    const customerDisabledHtml = renderToStaticMarkup(
      React.createElement(ds.CustomerShell, {
        activeNav: 'home',
        onSelectNav: () => {},
        isOnline: true,
        seasonalTheme: disabledTheme,
        children: React.createElement('div', null, 'Home'),
      })
    );
    assert.ok(!customerDisabledHtml.includes('data-seasonal-theme'));

    const authHtml = renderToStaticMarkup(
      React.createElement(ds.AuthEntryShell, {
        onBackHome: () => {},
        seasonalTheme: springTheme,
        children: React.createElement('div', null, 'Login'),
      })
    );
    assert.ok(authHtml.includes('data-seasonal-theme="spring"'));

    const staffHtml = renderToStaticMarkup(
      React.createElement(ds.StaffFieldShell, {
        staffName: 'Nhan vien A',
        isOnline: true,
        children: React.createElement('div', null, 'Staff'),
      })
    );
    assert.ok(!staffHtml.includes('data-seasonal-theme'));

    const coordinatorHtml = renderToStaticMarkup(
      React.createElement(ds.CoordinatorShell, {
        coordinatorName: 'Dieu phoi B',
        isOnline: true,
        activeTab: 'overview',
        onTabChange: () => {},
        children: React.createElement('div', null, 'Coordinator'),
      })
    );
    assert.ok(!coordinatorHtml.includes('data-seasonal-theme'));
  });
});
