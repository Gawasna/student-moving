import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  JobStatus,
  MAX_SYNC_RETRIES,
  SyncQueueItem,
  SyncStatus,
} from '@student-moving/shared';
import { setupWebTestEnvironment } from './setup';

// Register CSS stub loader for Node.js ESM before loading design-system components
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
const {
  applySyncFailureToQueue,
  applySyncSuccessToQueue,
  getRetryableOperations,
} = await import('../src/services/syncQueueHelpers');

describe('Design System Phase 1: Role Shells, Primitives, Patterns & Sync Retention', () => {
  before(() => {
    setupWebTestEnvironment();
  });

  describe('1. BrandMark & Role-Separated Shells (SSR Safe)', () => {
    it('renders BrandMark as an inline vector SVG instead of a fake SM div box', () => {
      const html = renderToStaticMarkup(React.createElement(ds.BrandMark, { size: 32, title: 'Logo' }));
      assert.ok(html.includes('<svg'));
      assert.ok(html.includes('<path'));
      assert.ok(!html.includes('>SM<'));
    });

    it('renders CustomerShell with BrandMark, customer nav, and accent CTA', () => {
      const html = renderToStaticMarkup(
        React.createElement(ds.CustomerShell, {
          activeNav: 'home',
          onSelectNav: () => {},
          isOnline: true,
          onNavigateLogin: () => {},
          children: React.createElement('div', null, 'Customer Content'),
        })
      );

      assert.ok(html.includes('<svg'));
      assert.ok(html.includes('Trang chủ'));
      assert.ok(html.includes('Dịch vụ'));
      assert.ok(html.includes('Bảng giá'));
      assert.ok(html.includes('Đặt dịch vụ'));
      assert.ok(html.includes('Customer Content'));
      assert.ok(!html.includes('>SM<'));
    });

    it('renders StaffFieldShell with ops field header, profile trigger with sync status, and zero customer footer', () => {
      const html = renderToStaticMarkup(
        React.createElement(ds.StaffFieldShell, {
          staffName: 'Lê Văn Cường',
          isOnline: true,
          isSyncing: false,
          pendingSyncCount: 0,
          onOpenSyncDrawer: () => {},
          onLogout: () => {},
          children: React.createElement('div', null, 'Field Content'),
        })
      );

      assert.ok(html.includes('data-density="field"'));
      assert.ok(html.includes('Lê Văn Cường'));
      assert.ok(html.includes('Tùy chọn nhân viên hiện trường'));
      assert.ok(html.includes('Đã đồng bộ'));
      assert.ok(html.includes('<button'));
      assert.ok(html.includes('Field Content'));
      assert.ok(!html.includes('Bảng giá tham khảo'));
      assert.ok(!html.includes('Câu hỏi thường gặp'));
    });

    it('renders CoordinatorShell with dispatch/staff module tabs, pending badge, and coordinator identity', () => {
      const html = renderToStaticMarkup(
        React.createElement(ds.CoordinatorShell, {
          coordinatorName: 'Trần Quốc Tuấn',
          isOnline: true,
          activeTab: 'dispatch',
          onTabChange: () => {},
          pendingCount: 7,
          incidentCount: 2,
          onLogout: () => {},
          children: React.createElement('div', null, 'Coordinator Content'),
        })
      );

      assert.ok(!html.includes('coordinator-header-title'));
      assert.ok(html.includes('Trung Tâm Điều Phối'));
      assert.ok(html.includes('Đơn hàng'));
      assert.ok(html.includes('Đội ngũ nhân sự'));
      assert.ok(html.includes('Trần Quốc Tuấn'));
      assert.ok(html.includes('7'));
      assert.ok(html.includes('Coordinator Content'));
    });

    it('renders AuthEntryShell with back-to-home link and offline guard banner when offline', () => {
      const html = renderToStaticMarkup(
        React.createElement(ds.AuthEntryShell, {
          isOffline: true,
          onBackHome: () => {},
          children: React.createElement('div', null, 'Auth Form'),
        })
      );

      assert.ok(html.includes('Về trang chủ'));
      assert.ok(html.includes('ngoại tuyến'));
      assert.ok(html.includes('Auth Form'));
    });
  });

  describe('2. Components & Form Accessibility Binding', () => {
    it('wires FormField id, aria-invalid, aria-describedby, and role=alert to Input', () => {
      const html = renderToStaticMarkup(
        React.createElement(ds.FormField, {
          label: 'Số điện thoại',
          required: true,
          error: 'Số điện thoại không hợp lệ',
          children: React.createElement(ds.Input, { placeholder: '0901234567' }),
        })
      );

      assert.ok(html.includes('for="ds-field-'));
      assert.ok(html.includes('id="ds-field-'));
      assert.ok(html.includes('aria-invalid="true"'));
      assert.ok(html.includes('aria-describedby="ds-field-'));
      assert.ok(html.includes('role="alert"'));
      assert.ok(html.includes('Số điện thoại không hợp lệ'));
    });

    it('renders StatusBadge with vector SVG icon and clean Vietnamese label', () => {
      const cleanHtml = renderToStaticMarkup(
        React.createElement(ds.StatusBadge, { status: JobStatus.ASSIGNED })
      );
      assert.ok(cleanHtml.includes('<svg'));
      assert.ok(cleanHtml.includes('Đã giao'));
      assert.ok(!cleanHtml.includes('(Assigned)'));

      const codeHtml = renderToStaticMarkup(
        React.createElement(ds.StatusBadge, { status: JobStatus.ASSIGNED, showCode: true })
      );
      assert.ok(codeHtml.includes('Đã giao (Assigned)'));
    });

    it('supports Button accent variant and field touchSize', () => {
      const html = renderToStaticMarkup(
        React.createElement(
          ds.Button,
          { variant: 'accent', touchSize: 'field' },
          'Đặt dịch vụ ngay'
        )
      );
      assert.ok(html.includes('accent'));
      assert.ok(html.includes('fieldTouch'));
      assert.ok(html.includes('Đặt dịch vụ ngay'));
    });
  });

  describe('3. Mandatory UI State Patterns & Field Patterns', () => {
    it('renders SyncIndicator as an accessible <button> across all required states including Synced', () => {
      const synced = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: true, showSynced: true })
      );
      assert.ok(synced.startsWith('<button'));
      assert.ok(synced.includes('Đã đồng bộ'));

      const local = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: true, isLocalSaved: true })
      );
      assert.ok(local.includes('Đã lưu cục bộ'));

      const pending = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: true, pendingCount: 3 })
      );
      assert.ok(pending.includes('3 thay đổi chờ gửi'));

      const syncing = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: true, isSyncing: true })
      );
      assert.ok(syncing.includes('Đang đồng bộ...'));

      const offline = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: false, pendingCount: 2 })
      );
      assert.ok(offline.includes('Ngoại tuyến (2 chờ gửi)'));

      const error = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: true, hasError: true, pendingCount: 1 })
      );
      assert.ok(error.includes('Đồng bộ lỗi (1)'));

      const conflict = renderToStaticMarkup(
        React.createElement(ds.SyncIndicator, { isOnline: true, hasConflict: true, pendingCount: 1 })
      );
      assert.ok(conflict.includes('Xung đột dữ liệu (1)'));
    });

    it('renders ErrorSummary, AccessDeniedState, LocalSaveBadge, SignaturePad, and EvidencePhotoPicker', () => {
      const errHtml = renderToStaticMarkup(
        React.createElement(ds.ErrorSummary, {
          errors: [{ field: 'Địa chỉ', fieldId: 'addr', message: 'Thiếu địa chỉ lấy đồ' }],
        })
      );
      assert.ok(errHtml.includes('role="alert"'));
      assert.ok(errHtml.includes('tabindex="-1"') || errHtml.includes('tabIndex="-1"'));
      assert.ok(errHtml.includes('Thiếu địa chỉ lấy đồ'));

      const deniedHtml = renderToStaticMarkup(
        React.createElement(ds.AccessDeniedState, {
          userName: 'Nguyễn Văn B',
          currentRole: 'STAFF',
          onLogout: () => {},
        })
      );
      assert.ok(deniedHtml.includes('Không có quyền truy cập'));
      assert.ok(deniedHtml.includes('Nguyễn Văn B'));

      const localHtml = renderToStaticMarkup(React.createElement(ds.LocalSaveBadge, {}));
      assert.ok(localHtml.includes('Đã lưu trên thiết bị'));

      const sigHtml = renderToStaticMarkup(React.createElement(ds.SignaturePad, {}));
      assert.ok(sigHtml.includes('<canvas'));
      assert.ok(sigHtml.includes('touch-action') || sigHtml.includes('canvas'));
      assert.ok(sigHtml.includes('Ký lại'));

      const photoHtml = renderToStaticMarkup(
        React.createElement(ds.EvidencePhotoPicker, {
          photos: [],
          onChange: () => {},
        })
      );
      assert.ok(photoHtml.includes('type="file"'));
      assert.ok(photoHtml.includes('capture="environment"'));
    });
  });

  describe('4. SyncQueue Retry Retention (Never Drop Failed Mutations)', () => {
    const sampleOp: SyncQueueItem = {
      operationId: 'op-1',
      jobId: 'job-demo-001',
      type: 'INSPECT_ITEM',
      payload: { itemId: 'item-01' },
      status: SyncStatus.PENDING_SYNC,
      retryCount: 0,
      createdAt: '2026-11-25T00:00:00.000Z',
      updatedAt: '2026-11-25T00:00:00.000Z',
    };

    it('increments retryCount and marks PENDING_RETRY until MAX_SYNC_RETRIES, then FAILED', () => {
      const attempted = new Set(['op-1']);

      // Attempt 1 fails -> retryCount 1, PENDING_RETRY
      let q = applySyncFailureToQueue([sampleOp], attempted, 'HTTP 500');
      assert.strictEqual(q.length, 1);
      assert.strictEqual(q[0].retryCount, 1);
      assert.strictEqual(q[0].status, SyncStatus.PENDING_RETRY);
      assert.strictEqual(getRetryableOperations(q).length, 1);

      // Attempt 2 fails -> retryCount 2, PENDING_RETRY
      q = applySyncFailureToQueue(q, attempted, 'HTTP 503');
      assert.strictEqual(q[0].retryCount, 2);
      assert.strictEqual(q[0].status, SyncStatus.PENDING_RETRY);

      // Attempt 3 fails -> retryCount 3 === MAX_SYNC_RETRIES -> FAILED
      q = applySyncFailureToQueue(q, attempted, 'Network timeout');
      assert.strictEqual(MAX_SYNC_RETRIES, 3);
      assert.strictEqual(q[0].retryCount, 3);
      assert.strictEqual(q[0].status, SyncStatus.FAILED);
      assert.strictEqual(q[0].errorMessage, 'Network timeout');
    });

    it('removes synced operations on successful batch response while retaining failed ones', () => {
      const op2: SyncQueueItem = { ...sampleOp, operationId: 'op-2' };
      const attempted = new Set(['op-1', 'op-2']);
      const next = applySyncSuccessToQueue([sampleOp, op2], attempted, {
        syncedAt: '2026-11-25T00:05:00.000Z',
        results: [
          { operationId: 'op-1', success: true, processedAt: '2026-11-25T00:05:00.000Z' },
          {
            operationId: 'op-2',
            success: false,
            error: 'Version conflict',
            processedAt: '2026-11-25T00:05:00.000Z',
          },
        ],
      });

      assert.strictEqual(next.length, 1);
      assert.strictEqual(next[0].operationId, 'op-2');
      assert.strictEqual(next[0].status, SyncStatus.PENDING_RETRY);
      assert.strictEqual(next[0].retryCount, 1);
      assert.strictEqual(next[0].errorMessage, 'Version conflict');
    });
  });
});
