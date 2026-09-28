import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  JobStatus,
  StaffRole,
  canTransitionJob,
  assertJobTransition,
  canAssignStaffToJob,
  applyOccMutation,
} from '../src/index.js';

/**
 * Shared Module Test: Domain State Machine & OCC Invariants
 * Ownership: packages/shared
 * Traceability:
 * - specs/foundation/ARCH-CORE-DOMAIN-MODEL.md (Section 3: Job State Machine)
 * - contracts/CONTRACT-DATABASE-SCHEMA.md (Actor Assignment Invariant)
 * - specs/migrations/MIGRATION-001-COORDINATOR-ACTOR.md
 */
describe('Shared Domain: State Machine & OCC Invariants', () => {
  describe('1. Actor Model & Assignment Invariants', () => {
    it('should strictly allow assigning a staff member with role STAFF to a job', () => {
      const result = canAssignStaffToJob(StaffRole.STAFF);
      assert.strictEqual(result.allowed, true);
      assert.strictEqual(result.reason, undefined);
    });

    it('should strictly reject assigning a coordinator to execute a job in the field', () => {
      const result = canAssignStaffToJob(StaffRole.COORDINATOR);
      assert.strictEqual(result.allowed, false);
      assert.match(result.reason || '', /Actor model violation/i);
    });
  });

  describe('2. Canonical Job State Machine Transitions', () => {
    it('should permit the exact canonical linear sequence of field operations', () => {
      const canonicalSteps: JobStatus[] = [
        JobStatus.ASSIGNED,
        JobStatus.IN_PROGRESS,
        JobStatus.PICKUP_COMPLETED,
        JobStatus.IN_TRANSIT,
        JobStatus.DELIVERY_INSPECTION,
        JobStatus.COMPLETED,
      ];

      for (let i = 0; i < canonicalSteps.length - 1; i++) {
        const from = canonicalSteps[i];
        const to = canonicalSteps[i + 1];
        const result = canTransitionJob(from, to);
        assert.strictEqual(
          result.allowed,
          true,
          `Expected legal progression from ${from} to ${to}`
        );
        assert.doesNotThrow(() => assertJobTransition(from, to));
      }
    });

    it('should permit abandonment from all active intermediate states when a valid reason is provided', () => {
      const abandonableStates: JobStatus[] = [
        JobStatus.ASSIGNED,
        JobStatus.IN_PROGRESS,
        JobStatus.PICKUP_COMPLETED,
        JobStatus.IN_TRANSIT,
        JobStatus.DELIVERY_INSPECTION,
      ];

      const validReason = 'Khách hàng hủy phòng trọ do sự cố đột xuất';

      for (const state of abandonableStates) {
        const result = canTransitionJob(state, JobStatus.ABANDONED, { abandonedReason: validReason });
        assert.strictEqual(
          result.allowed,
          true,
          `Expected job in ${state} to be abandonable with valid reason`
        );
        assert.doesNotThrow(() =>
          assertJobTransition(state, JobStatus.ABANDONED, { abandonedReason: validReason })
        );
      }
    });

    it('should reject abandonment if abandonedReason is missing, whitespace, or shorter than 5 chars', () => {
      const invalidReasons = ['', '   ', 'abc', undefined];

      for (const reason of invalidReasons) {
        const result = canTransitionJob(JobStatus.IN_PROGRESS, JobStatus.ABANDONED, {
          abandonedReason: reason,
        });
        assert.strictEqual(result.allowed, false);
        assert.match(result.reason || '', /abandonedReason with at least 5 characters/i);

        assert.throws(
          () => assertJobTransition(JobStatus.IN_PROGRESS, JobStatus.ABANDONED, { abandonedReason: reason }),
          /Domain Invariant Violation/
        );
      }
    });

    it('should strictly reject transitions originating from terminal states (COMPLETED, ABANDONED)', () => {
      const terminalStates = [JobStatus.COMPLETED, JobStatus.ABANDONED];
      const allStates = Object.values(JobStatus);

      for (const terminal of terminalStates) {
        for (const target of allStates) {
          const result = canTransitionJob(terminal, target);
          assert.strictEqual(
            result.allowed,
            false,
            `Expected terminal state ${terminal} to disallow transition to ${target}`
          );
          assert.throws(
            () => assertJobTransition(terminal, target),
            /Domain Invariant Violation/
          );
        }
      }
    });

    it('should strictly reject illegal skipping and reversals in the lifecycle', () => {
      const illegalPairs: Array<[JobStatus, JobStatus]> = [
        [JobStatus.ASSIGNED, JobStatus.COMPLETED],
        [JobStatus.ASSIGNED, JobStatus.PICKUP_COMPLETED],
        [JobStatus.IN_PROGRESS, JobStatus.IN_TRANSIT],
        [JobStatus.IN_PROGRESS, JobStatus.COMPLETED],
        [JobStatus.PICKUP_COMPLETED, JobStatus.COMPLETED],
        [JobStatus.IN_PROGRESS, JobStatus.ASSIGNED],
        [JobStatus.PICKUP_COMPLETED, JobStatus.IN_PROGRESS],
        [JobStatus.IN_TRANSIT, JobStatus.PICKUP_COMPLETED],
        [JobStatus.DELIVERY_INSPECTION, JobStatus.IN_TRANSIT],
      ];

      for (const [from, to] of illegalPairs) {
        const result = canTransitionJob(from, to);
        assert.strictEqual(
          result.allowed,
          false,
          `Expected transition from ${from} to ${to} to be illegal`
        );
        assert.throws(
          () => assertJobTransition(from, to),
          /Domain Invariant Violation/
        );
      }
    });
  });

  describe('3. Concurrency Version Monotonicity (OCC Invariant)', () => {
    interface TestJob {
      id: string;
      status: JobStatus;
      version: number;
    }

    it('should apply mutation and increment version monotonically when expectedVersion matches current version', () => {
      const initialJob: TestJob = {
        id: 'job-123',
        status: JobStatus.ASSIGNED,
        version: 1,
      };

      const mutatedJob = applyOccMutation(initialJob, 1, () => ({
        status: JobStatus.IN_PROGRESS,
      }));

      assert.strictEqual(mutatedJob.status, JobStatus.IN_PROGRESS);
      assert.strictEqual(mutatedJob.version, 2, 'Version must be incremented by 1');
      assert.strictEqual(initialJob.version, 1, 'Original job should remain unchanged');
    });

    it('should strictly reject mutation and throw OCC Conflict when expectedVersion does not match current version', () => {
      const currentJob: TestJob = {
        id: 'job-123',
        status: JobStatus.IN_PROGRESS,
        version: 3,
      };

      const staleClientVersion = 2;

      assert.throws(
        () =>
          applyOccMutation(currentJob, staleClientVersion, () => ({
            status: JobStatus.PICKUP_COMPLETED,
          })),
        /OCC Conflict: Expected version 2 does not match current version 3/
      );

      assert.strictEqual(currentJob.status, JobStatus.IN_PROGRESS);
      assert.strictEqual(currentJob.version, 3);
    });
  });
});
