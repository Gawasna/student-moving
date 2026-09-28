import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { FilesystemStorageAdapter } from '../../src/storage/filesystem.adapter';

/**
 * Storage Boundary & Security Invariant Test
 * Layer: Storage Boundary / Persistence Integration
 * Ownership: Storage Subsystem
 * Traceability: specs/migrations/MIGRATION-002A-HOMELAB-STORAGE-BOUNDARY.md
 */
describe('Storage Boundary: Filesystem Adapter & Path Traversal Defense', () => {
  const testStorageDir = path.resolve('.scratch-server-storage-test');
  let storage: FilesystemStorageAdapter;

  before(() => {
    if (fs.existsSync(testStorageDir)) {
      fs.rmSync(testStorageDir, { recursive: true, force: true });
    }
    fs.mkdirSync(testStorageDir, { recursive: true });
    storage = new FilesystemStorageAdapter(testStorageDir);
  });

  after(() => {
    if (fs.existsSync(testStorageDir)) {
      fs.rmSync(testStorageDir, { recursive: true, force: true });
    }
  });

  describe('1. File Storage Operations (Happy Paths)', () => {
    it('should successfully store and retrieve binary payload', async () => {
      const sampleKey = 'evidence/checkpoint-01.txt';
      const sampleContent = Buffer.from('STUDENT_MOVING_EVIDENCE_PAYLOAD_TEST');

      await storage.put(sampleKey, sampleContent, 'text/plain');

      const exists = await storage.exists(sampleKey);
      assert.strictEqual(exists, true);

      const retrieved = await storage.get(sampleKey);
      assert.deepStrictEqual(retrieved, sampleContent);
    });

    it('should delete existing files cleanly and handle deleting non-existent files idempotently', async () => {
      const sampleKey = 'signatures/sig-001.txt';
      await storage.put(sampleKey, Buffer.from('SIGNATURE_TEST_BYTES'));

      assert.strictEqual(await storage.exists(sampleKey), true);
      await storage.delete(sampleKey);
      assert.strictEqual(await storage.exists(sampleKey), false);

      await assert.doesNotReject(async () => {
        await storage.delete(sampleKey);
      });
    });

    it('should report healthy storage status when directory is accessible', async () => {
      const isHealthy = await storage.checkHealth();
      assert.strictEqual(isHealthy, true);
    });
  });

  describe('2. Path Traversal & Security Invariants (Negative Paths)', () => {
    it('should strictly reject path traversal attacks using relative ".." references', async () => {
      const traversalAttacks = [
        '../outside.txt',
        '../../etc/passwd',
        'evidence/../../../secret.env',
        '..\\windows\\system32',
      ];

      for (const attackKey of traversalAttacks) {
        await assert.rejects(
          async () => {
            await storage.put(attackKey, Buffer.from('ATTACK'));
          },
          /Path traversal|Path escape/i,
          `Expected attack key ${attackKey} to be rejected with Path traversal error`
        );
      }
    });

    it('should sanitize leading slashes and enforce containment within storageRoot', async () => {
      const rootAttackKey = '/absolute/path/attempt.txt';
      await storage.put(rootAttackKey, Buffer.from('SANITIZED_CONTENT'));

      const fileExistsInRoot = await storage.exists('absolute/path/attempt.txt');
      assert.strictEqual(fileExistsInRoot, true);

      await storage.delete('absolute/path/attempt.txt');
    });
  });
});
