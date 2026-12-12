import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DelayStatus, JobStatus } from '@student-moving/shared';
import {
  computeInterpolatedEta,
  evaluatePickupDelayTransition,
} from '../src/services/eta-sla.service';

describe('ETA & Pickup Delay SLA', () => {
  const scheduledAt = new Date('2026-12-13T09:00:00.000Z');

  it('returns scheduledAt for ASSIGNED or un-checked-in IN_PROGRESS', () => {
    assert.equal(
      computeInterpolatedEta({
        status: JobStatus.ASSIGNED,
        scheduledAt,
        pickupCheckinAt: null,
        estimatedDurationMinutes: 25,
      })?.toISOString(),
      scheduledAt.toISOString()
    );

    assert.equal(
      computeInterpolatedEta({
        status: JobStatus.IN_PROGRESS,
        scheduledAt,
        pickupCheckinAt: null,
        estimatedDurationMinutes: 25,
      })?.toISOString(),
      scheduledAt.toISOString()
    );
  });

  it('interpolates IN_TRANSIT ETA from now + estimatedDurationMinutes', () => {
    const now = new Date('2026-12-13T09:20:00.000Z');
    const eta = computeInterpolatedEta({
      status: JobStatus.IN_TRANSIT,
      scheduledAt,
      pickupCheckinAt: new Date('2026-12-13T09:05:00.000Z'),
      estimatedDurationMinutes: 40,
      now,
    });
    assert.equal(eta?.toISOString(), '2026-12-13T10:00:00.000Z');
  });

  it('transitions to AT_RISK 15 minutes before scheduledAt when still ASSIGNED', () => {
    const now = new Date('2026-12-13T08:46:00.000Z');
    const next = evaluatePickupDelayTransition({
      status: JobStatus.ASSIGNED,
      pickupCheckinAt: null,
      scheduledAt,
      etaAt: scheduledAt,
      currentDelayStatus: DelayStatus.ON_TIME,
      now,
    });
    assert.equal(next, DelayStatus.AT_RISK);
  });

  it('transitions to AT_RISK when IN_PROGRESS GPS ETA exceeds scheduledAt', () => {
    const now = new Date('2026-12-13T08:40:00.000Z');
    const next = evaluatePickupDelayTransition({
      status: JobStatus.IN_PROGRESS,
      pickupCheckinAt: null,
      scheduledAt,
      etaAt: new Date('2026-12-13T09:08:00.000Z'),
      currentDelayStatus: DelayStatus.ON_TIME,
      now,
    });
    assert.equal(next, DelayStatus.AT_RISK);
  });

  it('transitions to DELAYED after scheduledAt + 15 minutes without pickupCheckinAt', () => {
    const now = new Date('2026-12-13T09:16:00.000Z');
    const next = evaluatePickupDelayTransition({
      status: JobStatus.IN_PROGRESS,
      pickupCheckinAt: null,
      scheduledAt,
      etaAt: scheduledAt,
      currentDelayStatus: DelayStatus.AT_RISK,
      now,
    });
    assert.equal(next, DelayStatus.DELAYED);
  });

  it('does not trigger AT_RISK or DELAYED once checked in or IN_TRANSIT', () => {
    const now = new Date('2026-12-13T09:45:00.000Z');
    assert.equal(
      evaluatePickupDelayTransition({
        status: JobStatus.IN_TRANSIT,
        pickupCheckinAt: new Date('2026-12-13T09:05:00.000Z'),
        scheduledAt,
        etaAt: new Date('2026-12-13T09:30:00.000Z'),
        currentDelayStatus: DelayStatus.ON_TIME,
        now,
      }),
      null
    );
  });
});
