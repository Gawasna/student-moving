import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupWebTestEnvironment } from './setup';
import { authService, CustomerSession, StaffSession } from '../src/services/auth.service';

/**
 * Service Test: AuthService Session Persistence & Browser Storage Lifecycle
 * Ownership: apps/web
 * Traceability:
 * - contracts/CONTRACT-AUTH-LOGIN.md (Section 15: Session Management)
 * - specs/designs/SPEC-DESIGN-STAFF-ENTRY.md (Section 16: Staff Session Storage)
 */
describe('Frontend Service: AuthService Session Lifecycle', () => {
  before(() => {
    setupWebTestEnvironment();
  });

  beforeEach(() => {
    authService.clearSession();
    authService.clearStaffSession();
  });

  describe('1. Customer Session Persistence', () => {
    it('should return null and unauthenticated when no session exists in localStorage', () => {
      assert.strictEqual(authService.getSession(), null);
      assert.strictEqual(authService.isAuthenticated(), false);
    });

    it('should save, read, and verify valid customer session in localStorage', () => {
      const sampleSession: CustomerSession = {
        token: 'jwt-customer-test-token-12345',
        customer: {
          id: 'cust-uuid-001',
          phone: '0988111222',
          displayName: 'Nguyễn Văn Test',
          createdAt: new Date().toISOString(),
        },
      };

      authService.setSession(sampleSession);

      assert.strictEqual(authService.isAuthenticated(), true);
      const retrieved = authService.getSession();
      assert.ok(retrieved);
      assert.strictEqual(retrieved.token, sampleSession.token);
      assert.strictEqual(retrieved.customer.id, sampleSession.customer.id);
      assert.strictEqual(retrieved.customer.displayName, sampleSession.customer.displayName);
    });

    it('should clear customer session completely on logout', () => {
      authService.setSession({
        token: 'token-to-be-cleared',
        customer: {
          id: 'cust-to-clear',
          phone: '0988000000',
          displayName: 'Tạm Biệt',
          createdAt: '',
        },
      });

      assert.strictEqual(authService.isAuthenticated(), true);
      authService.clearSession();
      assert.strictEqual(authService.isAuthenticated(), false);
      assert.strictEqual(authService.getSession(), null);
    });

    it('should gracefully handle corrupted or non-JSON data in localStorage without crashing', () => {
      localStorage.setItem('student_moving_customer_session', 'CORRUPT_NON_JSON_DATA_#@!');
      assert.strictEqual(authService.getSession(), null);
      assert.strictEqual(authService.isAuthenticated(), false);
    });
  });

  describe('2. Staff Session Persistence', () => {
    it('should return null and unauthenticated when no staff session exists', () => {
      assert.strictEqual(authService.getStaffSession(), null);
      assert.strictEqual(authService.isStaffAuthenticated(), false);
    });

    it('should save, read, and verify staff session accurately', () => {
      const staffSession: StaffSession = {
        token: 'staff-jwt-token-999',
        staff: {
          id: 'staff-001',
          phone: '0988000111',
          displayName: 'Lê Văn Cường',
          role: 'STAFF',
          status: 'ACTIVE',
        },
      };

      authService.setStaffSession(staffSession);

      assert.strictEqual(authService.isStaffAuthenticated(), true);
      const retrieved = authService.getStaffSession();
      assert.ok(retrieved);
      assert.strictEqual(retrieved.staff.role, 'STAFF');
      assert.strictEqual(retrieved.staff.id, 'staff-001');

      authService.clearStaffSession();
      assert.strictEqual(authService.isStaffAuthenticated(), false);
      assert.strictEqual(authService.getStaffSession(), null);
    });
  });

  describe('3. Coordinator Session Persistence & Role Resolution', () => {
    it('should identify coordinator session and verify role accurately', () => {
      const coordinatorSession: StaffSession = {
        token: 'coord-jwt-token-777',
        staff: {
          id: 'coord-001',
          phone: '0988000999',
          displayName: 'Trần Văn Điều Phối',
          role: 'COORDINATOR',
          status: 'ACTIVE',
        },
      };

      authService.setStaffSession(coordinatorSession);

      assert.strictEqual(authService.isStaffAuthenticated(), true);
      assert.strictEqual(authService.isCoordinatorAuthenticated(), true);
      assert.strictEqual(authService.getCurrentUserRole(), 'coordinator');

      const retrieved = authService.getStaffSession();
      assert.ok(retrieved);
      assert.strictEqual(retrieved.staff.role, 'COORDINATOR');

      authService.clearStaffSession();
      assert.strictEqual(authService.isCoordinatorAuthenticated(), false);
      assert.strictEqual(authService.getCurrentUserRole(), null);
    });

    it('should distinguish customer role from internal staff/coordinator roles', () => {
      authService.setSession({
        token: 'cust-token-111',
        customer: {
          id: 'c-1',
          phone: '0912345678',
          displayName: 'Sinh Vien A',
          createdAt: '',
        },
      });

      assert.strictEqual(authService.getCurrentUserRole(), 'customer');
      assert.strictEqual(authService.isAuthenticated(), true);
      assert.strictEqual(authService.isStaffAuthenticated(), false);
      assert.strictEqual(authService.isCoordinatorAuthenticated(), false);
    });
  });

  describe('4. Active Session Verification & Authority Maintenance', () => {
    const originalFetch = globalThis.fetch;

    it('should return false when verifying session with no active token', async () => {
      const isValid = await authService.verifySession();
      assert.strictEqual(isValid, false);
    });

    it('should maintain session when backend verifies token successfully (HTTP 200)', async () => {
      authService.setStaffSession({
        token: 'valid-staff-token-2026',
        staff: {
          id: 'staff-001',
          phone: '0988000111',
          displayName: 'Lê Văn Cường',
          role: 'STAFF',
          status: 'ACTIVE',
        },
      });

      globalThis.fetch = async () =>
        new Response(JSON.stringify({ success: true, data: { role: 'staff' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });

      try {
        const isValid = await authService.verifySession();
        assert.strictEqual(isValid, true);
        assert.strictEqual(authService.isStaffAuthenticated(), true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('should clear stored session when backend rejects token as unauthorized (HTTP 401)', async () => {
      authService.setSession({
        token: 'expired-cust-token-999',
        customer: {
          id: 'c-expired',
          phone: '0901112233',
          displayName: 'Hết Hạn',
          createdAt: '',
        },
      });

      globalThis.fetch = async () =>
        new Response(JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });

      try {
        const isValid = await authService.verifySession();
        assert.strictEqual(isValid, false);
        assert.strictEqual(authService.isAuthenticated(), false);
        assert.strictEqual(authService.getSession(), null);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
