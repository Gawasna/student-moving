import { describe, it, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { JSDOM } from 'jsdom';

const cssStubLoader = `data:text/javascript,${encodeURIComponent(
  'export async function load(url, context, nextLoad) { if (url.endsWith(".css")) { return { format: "module", shortCircuit: true, source: "export default new Proxy({}, { get: (_, prop) => String(prop) });" }; } return nextLoad(url, context); }'
)}`;
register(cssStubLoader);
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react';
import {
  InspectionCheckpoint,
  ItemCondition,
  ItemInspectionModel,
  ItemModel,
} from '@student-moving/shared';
import { SignaturePadController } from '../src/features/jobs/components/signature-pad';
import { setupWebTestEnvironment } from './setup';

setupWebTestEnvironment();

let dom: JSDOM;
let root: Root | null = null;
let container: HTMLDivElement;

function setupJsdom(): void {
  dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000',
  });

  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    HTMLCanvasElement: dom.window.HTMLCanvasElement,
    Node: dom.window.Node,
    Event: dom.window.Event,
    MouseEvent: dom.window.MouseEvent,
    PointerEvent: dom.window.MouseEvent,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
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

  // Stub 2D canvas context for jsdom
  dom.window.HTMLCanvasElement.prototype.getContext = (() => ({
    scale: () => {},
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    lineCap: 'round',
    lineJoin: 'round',
    lineWidth: 2,
    strokeStyle: '#000',
  })) as unknown as typeof dom.window.HTMLCanvasElement.prototype.getContext;

  dom.window.HTMLCanvasElement.prototype.toDataURL = () =>
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
}

describe('Field Inspection & Signature UI (jsdom + Unit)', () => {
  before(() => {
    setupJsdom();
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    container?.remove();
  });

  it('SignaturePadController tracks strokes and resets cleanly', () => {
    const pad = new SignaturePadController();
    assert.equal(pad.hasStrokes(), false);

    pad.beginStroke({ x: 10, y: 10 });
    const prev = pad.appendPoint({ x: 30, y: 40 });
    assert.deepEqual(prev, { x: 10, y: 10 });
    pad.endStroke();
    assert.equal(pad.hasStrokes(), true);

    pad.clear();
    assert.equal(pad.hasStrokes(), false);
    assert.equal(pad.getStrokes().length, 0);
  });

  it('AC-2.4: SignatureCanvas & HandoverSummaryStep block empty canvas, accept pointer drawing, and reset on clear', async () => {
    const { HandoverSummaryStep } = await import(
      '../src/features/jobs/components/HandoverSummaryStep.js'
    );

    let submittedPayload: unknown = null;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root!.render(
        React.createElement(HandoverSummaryStep, {
          items: [],
          inspections: [],
          evidences: [],
          confirmedByName: 'Nguyen Van Nhan Vien',
          defaultSignerName: 'Tran Thi Sinh Vien',
          onComplete: (payload) => {
            submittedPayload = payload;
          },
        })
      );
    });

    const form = container.querySelector('form')!;
    assert.ok(form);

    // 1. Submit with empty canvas must be blocked
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.equal(submittedPayload, null);
    assert.ok(container.querySelector('[role="alert"]'));

    // 2. Draw strokes on canvas via pointer events
    const canvas = container.querySelector('canvas')!;
    assert.ok(canvas);
    await act(async () => {
      canvas.dispatchEvent(
        new dom.window.MouseEvent('pointerdown', { bubbles: true, clientX: 20, clientY: 20 })
      );
      canvas.dispatchEvent(
        new dom.window.MouseEvent('pointermove', { bubbles: true, clientX: 60, clientY: 50 })
      );
      canvas.dispatchEvent(
        new dom.window.MouseEvent('pointerup', { bubbles: true, clientX: 60, clientY: 50 })
      );
    });

    // 3. Submit now succeeds with confirmedByName and signerName
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.ok(submittedPayload);
    assert.equal((submittedPayload as { confirmedByName: string }).confirmedByName, 'Nguyen Van Nhan Vien');
    assert.equal((submittedPayload as { signerName: string }).signerName, 'Tran Thi Sinh Vien');

    // 4. Click "Xóa ký lại" resets canvas and blocks next submit
    submittedPayload = null;
    const clearBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Xóa ký lại')
    )!;
    assert.ok(clearBtn);
    await act(async () => {
      clearBtn.click();
    });
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.equal(submittedPayload, null);
  });

  it('AC-2.3: InspectionCard renders parallel PICKUP/DELIVERY and triggers Visual Alert only when degraded', async () => {
    const { InspectionCard } = await import('../src/features/jobs/components/InspectionCard.js');

    const item: ItemModel = {
      id: 'item-1',
      jobId: 'job-1',
      name: 'Tu lanh mini',
      quantity: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const pickup: ItemInspectionModel = {
      id: 'insp-p',
      itemId: 'item-1',
      checkpoint: InspectionCheckpoint.PICKUP,
      quantity: 1,
      condition: ItemCondition.GOOD,
      note: null,
      inspectedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const deliveryDegraded: ItemInspectionModel = {
      ...pickup,
      id: 'insp-d',
      checkpoint: InspectionCheckpoint.DELIVERY,
      condition: ItemCondition.DAMAGED,
    };

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root!.render(
        React.createElement(InspectionCard, {
          item,
          mode: InspectionCheckpoint.DELIVERY,
          pickupInspection: pickup,
          deliveryInspection: deliveryDegraded,
          evidences: [],
          evidenceUrls: {},
          onSelectCondition: () => {},
          onCapturePhoto: () => {},
        })
      );
    });

    assert.match(container.textContent || '', /Lúc lấy đồ \(Pickup\)/);
    assert.match(container.textContent || '', /Lúc bàn giao \(Delivery\)/);
    assert.ok(container.querySelector('[role="alert"]'));
    assert.match(container.textContent || '', /Chụp ảnh hư hại ngay/);

    // Now render GOOD -> GOOD: alert must disappear
    await act(async () => {
      root!.render(
        React.createElement(InspectionCard, {
          item,
          mode: InspectionCheckpoint.DELIVERY,
          pickupInspection: pickup,
          deliveryInspection: { ...deliveryDegraded, condition: ItemCondition.GOOD },
          evidences: [],
          evidenceUrls: {},
          onSelectCondition: () => {},
          onCapturePhoto: () => {},
        })
      );
    });

    assert.equal(container.querySelector('[role="alert"]'), null);
  });

  it('UI/UX Gate: zero fake-bracket glyphs in features/jobs TSX files', () => {
    const fakeBracketRegex = /\[[A-ZÀ-Ỹ0-9\s→X\?V\.\-]+\]/g;
    const jobsDir = path.resolve(process.cwd(), 'src/features/jobs');
    const files: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.tsx')) files.push(full);
      }
    };
    walk(jobsDir);

    assert.ok(files.length > 0);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(fakeBracketRegex);
      assert.equal(matches, null, `Fake bracket glyphs found in ${file}: ${matches?.join(', ')}`);
    }
  });

  it('HandoverSummaryStep allows signature-free completion in UNATTENDED dropoff mode when delivery photo exists', async () => {
    const { HandoverSummaryStep } = await import(
      '../src/features/jobs/components/HandoverSummaryStep.js'
    );
    const { EndpointPresence, EvidenceType, SyncStatus } = await import('@student-moving/shared');

    let submittedPayload: any = null;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    // 1. Blocked when no delivery photo exists
    await act(async () => {
      root!.render(
        React.createElement(HandoverSummaryStep, {
          items: [],
          inspections: [],
          evidences: [],
          confirmedByName: 'Nhan Vien B',
          defaultSignerName: '',
          dropoffPresence: EndpointPresence.UNATTENDED,
          onComplete: (payload) => {
            submittedPayload = payload;
          },
        })
      );
    });

    assert.equal(container.querySelector('canvas'), null);
    const form = container.querySelector('form')!;
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.equal(submittedPayload, null);

    // 2. Succeeds without signature when a DELIVERY evidence exists
    await act(async () => {
      root!.render(
        React.createElement(HandoverSummaryStep, {
          items: [],
          inspections: [],
          evidences: [
            {
              id: 'ev-delivery-1',
              jobId: 'job-1',
              itemId: null,
              type: EvidenceType.DELIVERY,
              storageKey: 'evidences/job-1/deliv.jpg',
              mimeType: 'image/jpeg',
              fileSize: 1024,
              capturedAt: new Date().toISOString(),
              latitude: null,
              longitude: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              isUploaded: true,
              localSyncStatus: SyncStatus.SYNCED,
            },
          ],
          confirmedByName: 'Nhan Vien B',
          defaultSignerName: '',
          dropoffPresence: EndpointPresence.UNATTENDED,
          onComplete: (payload) => {
            submittedPayload = payload;
          },
        })
      );
    });

    await act(async () => {
      container!.querySelector('form')!.dispatchEvent(
        new dom.window.Event('submit', { bubbles: true, cancelable: true })
      );
    });
    assert.ok(submittedPayload);
    assert.equal(submittedPayload.confirmedByName, 'Nhan Vien B');
    assert.equal(submittedPayload.signatureDataUrl, undefined);
  });

  it('InspectionCard shows delete button for local and PENDING synced evidences, hiding VERIFIED/REJECTED', async () => {
    const { InspectionCard } = await import(
      '../src/features/jobs/components/InspectionCard.js'
    );
    const { EvidenceReviewStatus, EvidenceType, InspectionCheckpoint, ItemSource, SyncStatus } = await import(
      '@student-moving/shared'
    );

    let deletedId: string | null = null;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    const now = new Date().toISOString();
    await act(async () => {
      root!.render(
        React.createElement(InspectionCard, {
          item: {
            id: 'item-del-1',
            jobId: 'job-1',
            createdByStaffId: null,
            name: 'Tu quan ao',
            quantity: 1,
            source: ItemSource.BOOKING,
            createdAt: now,
            updatedAt: now,
          },
          mode: InspectionCheckpoint.PICKUP,
          evidences: [
            {
              id: 'ev-local-1',
              jobId: 'job-1',
              itemId: 'item-del-1',
              type: EvidenceType.PICKUP,
              storageKey: '',
              mimeType: 'image/jpeg',
              fileSize: 512,
              capturedAt: now,
              latitude: null,
              longitude: null,
              createdAt: now,
              updatedAt: now,
              isUploaded: false,
              localFileKey: 'evidences/job-1/local.jpg',
              localSyncStatus: SyncStatus.PENDING_SYNC,
            },
            {
              id: 'ev-synced-pending',
              jobId: 'job-1',
              itemId: 'item-del-1',
              type: EvidenceType.PICKUP,
              storageKey: 'evidences/job-1/synced.jpg',
              mimeType: 'image/jpeg',
              fileSize: 512,
              capturedAt: now,
              latitude: null,
              longitude: null,
              createdAt: now,
              updatedAt: now,
              reviewStatus: EvidenceReviewStatus.PENDING,
              isUploaded: true,
              localSyncStatus: SyncStatus.SYNCED,
            },
            {
              id: 'ev-synced-verified',
              jobId: 'job-1',
              itemId: 'item-del-1',
              type: EvidenceType.PICKUP,
              storageKey: 'evidences/job-1/verified.jpg',
              mimeType: 'image/jpeg',
              fileSize: 512,
              capturedAt: now,
              latitude: null,
              longitude: null,
              createdAt: now,
              updatedAt: now,
              reviewStatus: EvidenceReviewStatus.VERIFIED,
              isUploaded: true,
              localSyncStatus: SyncStatus.SYNCED,
            },
          ],
          evidenceUrls: {},
          onSelectCondition: () => {},
          onCapturePhoto: () => {},
          onDeleteLocalEvidence: (id) => {
            deletedId = id;
          },
        })
      );
    });

    const deleteButtons = container.querySelectorAll('button[aria-label="Xóa ảnh chụp nhầm"]');
    assert.equal(deleteButtons.length, 2);
    await act(async () => {
      (deleteButtons[0] as HTMLButtonElement).click();
    });
    assert.equal(deletedId, 'ev-local-1');
  });
});
