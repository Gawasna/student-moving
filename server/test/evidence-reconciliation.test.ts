import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AuthPrincipal, EvidenceReviewStatus } from '@student-moving/shared';
import { JobMutationError, reviewJobEvidence } from '../src/services/job-mutation.service';

describe('Evidence review validation & authorization', () => {
  const staffActor: AuthPrincipal = {
    id: 'staff-1',
    role: 'staff',
    phone: '0900000001',
    displayName: 'Field Staff',
  };

  const customerActor: AuthPrincipal = {
    id: 'customer-1',
    role: 'customer',
    phone: '0900000002',
    displayName: 'Customer',
  };

  const coordinatorActor: AuthPrincipal = {
    id: 'coord-1',
    role: 'coordinator',
    phone: '0900000003',
    displayName: 'Coordinator',
  };

  it('rejects non-coordinator actors with 403 FORBIDDEN', async () => {
    await assert.rejects(
      () =>
        reviewJobEvidence('job-1', 'ev-1', staffActor, {
          status: EvidenceReviewStatus.VERIFIED,
        }),
      (err: unknown) =>
        err instanceof JobMutationError && err.statusCode === 403 && err.code === 'FORBIDDEN'
    );

    await assert.rejects(
      () =>
        reviewJobEvidence('job-1', 'ev-1', customerActor, {
          status: EvidenceReviewStatus.VERIFIED,
        }),
      (err: unknown) =>
        err instanceof JobMutationError && err.statusCode === 403 && err.code === 'FORBIDDEN'
    );
  });

  it('requires non-empty reviewNote when rejecting evidence', async () => {
    await assert.rejects(
      () =>
        reviewJobEvidence('job-1', 'ev-1', coordinatorActor, {
          status: EvidenceReviewStatus.REJECTED,
          reviewNote: '   ',
        }),
      (err: unknown) =>
        err instanceof JobMutationError &&
        err.statusCode === 400 &&
        err.code === 'VALIDATION_ERROR'
    );
  });
});
