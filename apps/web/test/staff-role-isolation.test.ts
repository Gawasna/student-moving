import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupWebTestEnvironment } from './setup';
import { authService } from '../src/services/auth.service';

/**
 * Feature Test: Staff & Coordinator Authentication & Role Isolation
 * Ownership: apps/web
 * Traceability:
 * - specs/designs/SPEC-DESIGN-STAFF-ENTRY.md (Section 13, 14: Role Isolation Architecture)
 * - contracts/CONTRACT-STAFF-WORKSPACE.md (AC-ST-01, AC-ST-04)
 * - contracts/CONTRACT-COORDINATOR-WORKSPACE.md (AC-CO-01, AC-CO-04)
 */
describe('Frontend Feature: Staff & Coordinator Role Isolation', () => {
  before(() => {
    setupWebTestEnvironment();
  });

  describe('1. Role-Aligned Authentication', () => {
    it('should authenticate field staff when intendedRole matches STAFF', async () => {
      const res = await authService.staffLogin({
        phone: '0988000111',
        password: 'Staff@2026',
        intendedRole: 'staff',
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.roleMismatch, undefined);
      assert.strictEqual(res.data?.staff.role, 'STAFF');
      assert.ok(res.data?.token);
    });

    it('should authenticate coordinator when intendedRole matches COORDINATOR', async () => {
      const res = await authService.staffLogin({
        phone: '0988000999',
        password: 'Staff@2026',
        intendedRole: 'coordinator',
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.roleMismatch, undefined);
      assert.strictEqual(res.data?.staff.role, 'COORDINATOR');
      assert.ok(res.data?.token);
    });
  });

  describe('2. Role Mismatch Boundary Protection (Negative Paths)', () => {
    it('should reject staff credential when attempted in coordinator context with roleMismatch flag', async () => {
      // 0988000111 is field staff, trying to log in as coordinator
      const res = await authService.staffLogin({
        phone: '0988000111',
        password: 'Staff@2026',
        intendedRole: 'coordinator',
      });

      assert.strictEqual(res.success, false);
      assert.strictEqual(res.roleMismatch, true);
      assert.strictEqual(res.error?.code, 'ROLE_MISMATCH');
      assert.match(res.error?.message || '', /không có quyền truy cập với vai trò Điều phối/i);
    });

    it('should reject coordinator credential when attempted in staff context with roleMismatch flag', async () => {
      // 0988000999 is coordinator, trying to log in as field staff
      const res = await authService.staffLogin({
        phone: '0988000999',
        password: 'Staff@2026',
        intendedRole: 'staff',
      });

      assert.strictEqual(res.success, false);
      assert.strictEqual(res.roleMismatch, true);
      assert.strictEqual(res.error?.code, 'ROLE_MISMATCH');
      assert.match(res.error?.message || '', /không có quyền truy cập với vai trò Nhân viên/i);
    });

    it('should reject non-existent staff phone numbers cleanly without roleMismatch flag', async () => {
      const res = await authService.staffLogin({
        phone: '0988999999',
        password: 'Staff@2026',
        intendedRole: 'staff',
      });

      assert.strictEqual(res.success, false);
      assert.strictEqual(res.roleMismatch, false);
      assert.strictEqual(res.error?.code, 'INVALID_CREDENTIALS');
    });
  });
});
