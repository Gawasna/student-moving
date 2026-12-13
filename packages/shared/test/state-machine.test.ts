import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BookingActorRole,
  BookingCompleteness,
  BookingStatus,
  JobStatus,
  StaffRole,
  canTransitionJob,
  assertJobTransition,
  canAssignStaffToJob,
  applyOccMutation,
  isStaffChatAllowedForJobStatus,
  canTransitionBooking,
  computeBookingCompleteness,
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

    it('should strictly reject unprivileged or invalid transitions from COMPLETED and terminal ABANDONED', () => {
      const terminalStates = [JobStatus.COMPLETED, JobStatus.ABANDONED];
      const allStates = Object.values(JobStatus);

      for (const terminal of terminalStates) {
        for (const target of allStates) {
          const result = canTransitionJob(terminal, target);
          assert.strictEqual(
            result.allowed,
            false,
            `Expected state ${terminal} without authorized actorRole to disallow transition to ${target}`
          );
          assert.throws(
            () => assertJobTransition(terminal, target),
            /Domain Invariant Violation/
          );
        }
      }
    });

    it('should enforce 2-step closure (COMPLETED -> CLIENT_CONFIRMED -> CLOSED) and Coordinator reopen with reason', () => {
      // Customer or System can confirm COMPLETED -> CLIENT_CONFIRMED
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.CLIENT_CONFIRMED, { actorRole: 'CUSTOMER' }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.CLIENT_CONFIRMED, { actorRole: 'SYSTEM' }).allowed,
        true
      );
      // Staff or Coordinator cannot bypass customer confirmation
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.CLIENT_CONFIRMED, { actorRole: StaffRole.STAFF }).allowed,
        false
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.CLOSED, { actorRole: StaffRole.COORDINATOR }).allowed,
        false
      );

      // Coordinator closes CLIENT_CONFIRMED -> CLOSED
      assert.strictEqual(
        canTransitionJob(JobStatus.CLIENT_CONFIRMED, JobStatus.CLOSED, { actorRole: StaffRole.COORDINATOR }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.CLIENT_CONFIRMED, JobStatus.CLOSED, { actorRole: 'CUSTOMER' }).allowed,
        false
      );

      // Coordinator reopens CLOSED -> IN_PROGRESS | COMPLETED only with valid reopenedReason
      assert.strictEqual(
        canTransitionJob(JobStatus.CLOSED, JobStatus.IN_PROGRESS, {
          actorRole: StaffRole.COORDINATOR,
          reopenedReason: 'abc',
        }).allowed,
        false
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.CLOSED, JobStatus.IN_PROGRESS, {
          actorRole: StaffRole.COORDINATOR,
          reopenedReason: 'Khách báo thiếu đồ cần kiểm tra lại',
        }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.CLOSED, JobStatus.COMPLETED, {
          actorRole: StaffRole.COORDINATOR,
          reopenedReason: 'Mở lại để xác nhận biên bản bổ sung',
        }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.CLOSED, JobStatus.IN_PROGRESS, {
          actorRole: StaffRole.STAFF,
          reopenedReason: 'Staff cannot reopen',
        }).allowed,
        false
      );
    });

    it('should forbid STAFF and CUSTOMER from transitioning a job to ABANDONED while allowing COORDINATOR', () => {
      assert.strictEqual(
        canTransitionJob(JobStatus.IN_PROGRESS, JobStatus.ABANDONED, {
          actorRole: StaffRole.STAFF,
          abandonedReason: 'Xe thủng lốp ngoài đường',
        }).allowed,
        false
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.IN_PROGRESS, JobStatus.ABANDONED, {
          actorRole: 'CUSTOMER',
          abandonedReason: 'Khách tự hủy giữa chừng',
        }).allowed,
        false
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.IN_PROGRESS, JobStatus.ABANDONED, {
          actorRole: StaffRole.COORDINATOR,
          abandonedReason: 'Điều phối viên xác nhận hủy chuyến',
        }).allowed,
        true
      );
    });

    it('should allow CUSTOMER/COORDINATOR to open DISPUTED from COMPLETED and COORDINATOR to finalize DISPUTED', () => {
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.DISPUTED, { actorRole: 'CUSTOMER' }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.DISPUTED, { actorRole: StaffRole.COORDINATOR }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.COMPLETED, JobStatus.DISPUTED, { actorRole: StaffRole.STAFF }).allowed,
        false
      );

      assert.strictEqual(
        canTransitionJob(JobStatus.DISPUTED, JobStatus.CLIENT_CONFIRMED, { actorRole: StaffRole.COORDINATOR }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.DISPUTED, JobStatus.CLOSED, { actorRole: StaffRole.COORDINATOR }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.DISPUTED, JobStatus.IN_PROGRESS, { actorRole: StaffRole.COORDINATOR }).allowed,
        true
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.DISPUTED, JobStatus.CLOSED, { actorRole: 'CUSTOMER' }).allowed,
        false
      );
      assert.strictEqual(
        canTransitionJob(JobStatus.DISPUTED, JobStatus.ABANDONED, { actorRole: StaffRole.COORDINATOR }).allowed,
        false
      );
    });

    it('should evaluate isStaffChatAllowedForJobStatus accurately across all statuses', () => {
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.ASSIGNED), true);
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.IN_PROGRESS), true);
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.COMPLETED), true);
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.DISPUTED), true);
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.CLIENT_CONFIRMED), true);
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.CLOSED), false);
      assert.strictEqual(isStaffChatAllowedForJobStatus(JobStatus.ABANDONED), false);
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

  describe('4. Booking Completeness & Symmetric 2-Way Confirmation', () => {
    it('should evaluate INCOMPLETE when coords, vehicleTier, or access details are missing', () => {
      assert.strictEqual(
        computeBookingCompleteness({
          pickupLat: 16.05,
          pickupLng: 108.2,
          dropoffLat: 16.06,
          dropoffLng: 108.21,
          vehicleTier: 'VAN_500',
        }),
        BookingCompleteness.INCOMPLETE
      );

      assert.strictEqual(
        computeBookingCompleteness({
          pickupLat: 16.05,
          pickupLng: 108.2,
          dropoffLat: 16.06,
          dropoffLng: 108.21,
          vehicleTier: 'VAN_500',
          pickupAccess: { stairFloors: 2, hasElevator: false, alleyDistanceMeters: 10 },
          dropoffAccess: { stairFloors: 1, hasElevator: true, alleyDistanceMeters: 0 },
        }),
        BookingCompleteness.COMPLETE
      );
    });

    it('should enforce symmetric 2-way transitions between Customer and Coordinator', () => {
      // Customer created -> Coordinator confirms
      assert.strictEqual(
        canTransitionBooking(BookingStatus.CREATED, BookingStatus.CONFIRMED, BookingActorRole.COORDINATOR).allowed,
        true
      );
      assert.strictEqual(
        canTransitionBooking(BookingStatus.CREATED, BookingStatus.CONFIRMED, BookingActorRole.CUSTOMER).allowed,
        false
      );

      // Coordinator submitted on behalf -> Customer confirms or edits back to CREATED
      assert.strictEqual(
        canTransitionBooking(
          BookingStatus.PENDING_CUSTOMER_CONFIRM,
          BookingStatus.CONFIRMED,
          BookingActorRole.CUSTOMER
        ).allowed,
        true
      );
      assert.strictEqual(
        canTransitionBooking(
          BookingStatus.PENDING_CUSTOMER_CONFIRM,
          BookingStatus.CONFIRMED,
          BookingActorRole.COORDINATOR
        ).allowed,
        false
      );
      assert.strictEqual(
        canTransitionBooking(
          BookingStatus.PENDING_CUSTOMER_CONFIRM,
          BookingStatus.CREATED,
          BookingActorRole.CUSTOMER
        ).allowed,
        true
      );
    });
  });
});
