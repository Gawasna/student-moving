import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuthPrincipal, StaffRole } from '@student-moving/shared';
import { assertJobOwnership, JobMutationError } from '../src/services/job-mutation.service';

describe('Multi-staff job ownership & helper authorization', () => {
  const leadStaff: AuthPrincipal = {
    id: 'staff-lead',
    role: 'staff',
    staffRole: StaffRole.STAFF,
    phone: '0900000001',
    displayName: 'Lead Staff',
  };

  const helperStaff: AuthPrincipal = {
    id: 'staff-helper',
    role: 'staff',
    staffRole: StaffRole.STAFF,
    phone: '0900000002',
    displayName: 'Helper Staff',
  };

  const outsiderStaff: AuthPrincipal = {
    id: 'staff-outsider',
    role: 'staff',
    staffRole: StaffRole.STAFF,
    phone: '0900000003',
    displayName: 'Outsider Staff',
  };

  it('allows both primary assignedStaffId and helper staff in JobAssignment', () => {
    const jobWithAssignments = {
      assignedStaffId: 'staff-lead',
      assignments: [{ staffId: 'staff-lead' }, { staffId: 'staff-helper' }],
    };

    assert.doesNotThrow(() => assertJobOwnership(jobWithAssignments, leadStaff));
    assert.doesNotThrow(() => assertJobOwnership(jobWithAssignments, helperStaff));
  });

  it('rejects helper staff when assignments relation is omitted and rejects unassigned staff', () => {
    const jobWithoutAssignments = {
      assignedStaffId: 'staff-lead',
    };
    assert.throws(
      () => assertJobOwnership(jobWithoutAssignments, helperStaff),
      (err: unknown) => err instanceof JobMutationError && err.statusCode === 403
    );

    const jobWithAssignments = {
      assignedStaffId: 'staff-lead',
      assignments: [{ staffId: 'staff-lead' }, { staffId: 'staff-helper' }],
    };
    assert.throws(
      () => assertJobOwnership(jobWithAssignments, outsiderStaff),
      (err: unknown) => err instanceof JobMutationError && err.statusCode === 403
    );
  });
});
