import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { createApp } from '../../src/app';

/**
 * API Integration Test: Offline Sync Batch Pipeline
 * Layer: Integration / System Boundary
 * Boundary: HTTP -> Offline Batch Ingestion -> Processing Results -> HTTP Response
 * Traceability: specs/foundation/ARCH-OFFLINE-SYNC-PROTOCOL.md (Section 6: Sync Protocol)
 */
describe('API Integration: Sync Batch Ingestion Pipeline', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('should accept offline batch operations and acknowledge individual operation results', async () => {
    const res = await fetch(`${baseUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'client-offline-device-integration',
        operations: [
          {
            operationId: 'op-integration-001',
            jobId: 'job-test-sync',
            type: 'CHECK_IN',
            payload: { pickupCheckinAt: new Date().toISOString() },
            status: 'PENDING_SYNC',
            retryCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
    });

    assert.strictEqual(res.status, 200);
    const json = (await res.json()) as any;
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.data?.results?.length, 1);
    assert.strictEqual(json.data?.results[0]?.operationId, 'op-integration-001');
    assert.strictEqual(json.data?.results[0]?.success, true);
    assert.ok(json.data?.syncedAt);
  });
});
