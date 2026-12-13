import {
  BookingActorRole,
  BookingCompleteness,
  BookingStatus,
  ItemCondition,
  JobStatus,
  StaffRole,
} from './enums.js';
import type { EconomyLocationAccess } from './economy/economy.types.js';

/**
 * Valid canonical transitions for JobStatus per DOMAIN.md Section 3
 * Linear progression:
 * ASSIGNED -> IN_PROGRESS -> PICKUP_COMPLETED -> IN_TRANSIT -> DELIVERY_INSPECTION -> COMPLETED
 */
const CANONICAL_SUCCESSOR_MAP: Record<JobStatus, JobStatus | null> = {
  [JobStatus.ASSIGNED]: JobStatus.IN_PROGRESS,
  [JobStatus.IN_PROGRESS]: JobStatus.PICKUP_COMPLETED,
  [JobStatus.PICKUP_COMPLETED]: JobStatus.IN_TRANSIT,
  [JobStatus.IN_TRANSIT]: JobStatus.DELIVERY_INSPECTION,
  [JobStatus.DELIVERY_INSPECTION]: JobStatus.COMPLETED,
  [JobStatus.COMPLETED]: null,
  [JobStatus.DISPUTED]: null,
  [JobStatus.CLIENT_CONFIRMED]: null,
  [JobStatus.CLOSED]: null,
  [JobStatus.ABANDONED]: null,
};

export type JobTransitionActorRole = StaffRole | 'CUSTOMER' | 'SYSTEM';

export interface JobTransitionOptions {
  abandonedReason?: string;
  reopenedReason?: string;
  actorRole?: JobTransitionActorRole;
}

const REOPENABLE_TARGET_STATES = new Set<JobStatus>([
  JobStatus.IN_PROGRESS,
  JobStatus.COMPLETED,
]);

const DISPUTED_TARGET_STATES = new Set<JobStatus>([
  JobStatus.CLIENT_CONFIRMED,
  JobStatus.CLOSED,
  JobStatus.IN_PROGRESS,
]);

const STAFF_CHAT_ALLOWED_STATES = new Set<JobStatus>([
  JobStatus.ASSIGNED,
  JobStatus.IN_PROGRESS,
  JobStatus.PICKUP_COMPLETED,
  JobStatus.IN_TRANSIT,
  JobStatus.DELIVERY_INSPECTION,
  JobStatus.COMPLETED,
  JobStatus.DISPUTED,
  JobStatus.CLIENT_CONFIRMED,
]);

/**
 * Returns true when field staff retain chat access in the customer's room
 * for a Job in the given status.
 */
export function isStaffChatAllowedForJobStatus(status: JobStatus): boolean {
  return STAFF_CHAT_ALLOWED_STATES.has(status);
}

/**
 * States that permit transition to ABANDONED
 */
const ABANDONABLE_STATES = new Set<JobStatus>([
  JobStatus.ASSIGNED,
  JobStatus.IN_PROGRESS,
  JobStatus.PICKUP_COMPLETED,
  JobStatus.IN_TRANSIT,
  JobStatus.DELIVERY_INSPECTION,
]);

export interface TransitionValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Validates whether a job transition from currentStatus to targetStatus is valid
 * per DOMAIN.md rules.
 */
export function canTransitionJob(
  currentStatus: JobStatus,
  targetStatus: JobStatus,
  options?: JobTransitionOptions
): TransitionValidationResult {
  // Same state is a no-op / disallowed transition
  if (currentStatus === targetStatus) {
    return {
      allowed: false,
      reason: `Job is already in state ${currentStatus}`,
    };
  }

  // ABANDONED is strictly terminal
  if (currentStatus === JobStatus.ABANDONED) {
    return {
      allowed: false,
      reason: `Cannot transition from terminal state ${currentStatus}`,
    };
  }

  // Closure step 1: COMPLETED -> CLIENT_CONFIRMED (Customer or System auto-confirm)
  // Or COMPLETED -> DISPUTED (Customer or Coordinator opens dispute)
  if (currentStatus === JobStatus.COMPLETED) {
    if (
      targetStatus === JobStatus.CLIENT_CONFIRMED &&
      (options?.actorRole === 'CUSTOMER' || options?.actorRole === 'SYSTEM')
    ) {
      return { allowed: true };
    }
    if (
      targetStatus === JobStatus.DISPUTED &&
      (options?.actorRole === 'CUSTOMER' || options?.actorRole === StaffRole.COORDINATOR)
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Transition from ${JobStatus.COMPLETED} to ${targetStatus} is not allowed for actor ${options?.actorRole ?? 'UNKNOWN'}`,
    };
  }

  // Dispute resolution: DISPUTED -> CLIENT_CONFIRMED | CLOSED | IN_PROGRESS (Coordinator only)
  if (currentStatus === JobStatus.DISPUTED) {
    if (options?.actorRole !== StaffRole.COORDINATOR) {
      return {
        allowed: false,
        reason: `Resolving a ${JobStatus.DISPUTED} job requires COORDINATOR role`,
      };
    }
    if (!DISPUTED_TARGET_STATES.has(targetStatus)) {
      return {
        allowed: false,
        reason: `Disputed job can only transition to CLIENT_CONFIRMED, CLOSED, or IN_PROGRESS, not ${targetStatus}`,
      };
    }
    return { allowed: true };
  }

  // Closure step 2: CLIENT_CONFIRMED -> CLOSED (Coordinator only)
  if (currentStatus === JobStatus.CLIENT_CONFIRMED) {
    if (
      targetStatus === JobStatus.CLOSED &&
      options?.actorRole === StaffRole.COORDINATOR
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Transition from ${JobStatus.CLIENT_CONFIRMED} to ${targetStatus} requires COORDINATOR`,
    };
  }

  // Reopen: CLOSED -> IN_PROGRESS | COMPLETED (Coordinator only + mandatory reopenedReason)
  if (currentStatus === JobStatus.CLOSED) {
    if (options?.actorRole !== StaffRole.COORDINATOR) {
      return {
        allowed: false,
        reason: `Reopening a ${JobStatus.CLOSED} job requires COORDINATOR role`,
      };
    }
    if (!REOPENABLE_TARGET_STATES.has(targetStatus)) {
      return {
        allowed: false,
        reason: `Closed job can only reopen to IN_PROGRESS or COMPLETED, not ${targetStatus}`,
      };
    }
    const reason = options?.reopenedReason?.trim();
    if (!reason || reason.length < 5) {
      return {
        allowed: false,
        reason: 'Reopening a closed job requires a reopenedReason with at least 5 characters',
      };
    }
    return { allowed: true };
  }

  // Transition to ABANDONED
  if (targetStatus === JobStatus.ABANDONED) {
    if (options?.actorRole === StaffRole.STAFF || options?.actorRole === 'CUSTOMER') {
      return {
        allowed: false,
        reason: 'Only COORDINATOR or SYSTEM can transition a job to ABANDONED',
      };
    }
    if (!ABANDONABLE_STATES.has(currentStatus)) {
      return {
        allowed: false,
        reason: `State ${currentStatus} cannot be abandoned`,
      };
    }
    const reason = options?.abandonedReason?.trim();
    if (!reason || reason.length < 5) {
      return {
        allowed: false,
        reason: 'Abandoning a job requires an abandonedReason with at least 5 characters',
      };
    }
    return { allowed: true };
  }

  // Canonical linear progression
  const expectedNext = CANONICAL_SUCCESSOR_MAP[currentStatus];
  if (targetStatus !== expectedNext) {
    return {
      allowed: false,
      reason: `Invalid transition from ${currentStatus} to ${targetStatus}. Expected next state is ${expectedNext || 'none'}.`,
    };
  }

  return { allowed: true };
}

/**
 * Asserts that a job transition is valid, throwing an Error if not
 */
export function assertJobTransition(
  currentStatus: JobStatus,
  targetStatus: JobStatus,
  options?: JobTransitionOptions
): void {
  const result = canTransitionJob(currentStatus, targetStatus, options);
  if (!result.allowed) {
    throw new Error(`Domain Invariant Violation: ${result.reason}`);
  }
}

/**
 * Assignment Invariant: Only staff with role STAFF can be assigned to execute a Job in the field.
 * Coordinators manage bookings and schedules, but cannot be assigned as field operators.
 */
export function canAssignStaffToJob(staffRole: StaffRole): TransitionValidationResult {
  if (staffRole === StaffRole.STAFF) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Actor model violation: Role ${staffRole} cannot be assigned as field staff on a Job`,
  };
}

/**
 * Optimistic Concurrency Control (OCC) helper
 * Validates version match and produces next monotonic version
 */
export function applyOccMutation<T extends { version: number }>(
  entity: T,
  expectedVersion: number,
  mutation: (current: T) => Partial<T>
): T {
  if (entity.version !== expectedVersion) {
    throw new Error(
      `OCC Conflict: Expected version ${expectedVersion} does not match current version ${entity.version}`
    );
  }

  const updates = mutation(entity);
  return {
    ...entity,
    ...updates,
    version: entity.version + 1,
  };
}

export const STAFF_JOB_CONFLICT_WINDOW_HOURS = 4;

const CONDITION_SEVERITY: Record<ItemCondition, number> = {
  [ItemCondition.GOOD]: 0,
  [ItemCondition.UNKNOWN]: 1,
  [ItemCondition.MINOR_DAMAGE]: 2,
  [ItemCondition.DAMAGED]: 3,
};

/**
 * Returns true if the delivery inspection condition represents a degradation
 * compared to the pickup condition (e.g. GOOD -> MINOR_DAMAGE/DAMAGED,
 * MINOR_DAMAGE -> DAMAGED, or UNKNOWN -> DAMAGED).
 */
export function isConditionDegraded(
  pickupCondition?: ItemCondition | null,
  deliveryCondition?: ItemCondition | null
): boolean {
  if (!pickupCondition || !deliveryCondition) {
    return false;
  }
  if (pickupCondition === ItemCondition.UNKNOWN && deliveryCondition === ItemCondition.MINOR_DAMAGE) {
    return false;
  }
  return CONDITION_SEVERITY[deliveryCondition] > CONDITION_SEVERITY[pickupCondition];
}

export interface BookingCompletenessInput {
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  vehicleTier?: string | null;
  pickupAccess?: Partial<EconomyLocationAccess> | null;
  dropoffAccess?: Partial<EconomyLocationAccess> | null;
}

function hasAccessDetails(access?: Partial<EconomyLocationAccess> | null): boolean {
  if (!access) return false;
  return (
    typeof access.stairFloors === 'number' &&
    typeof access.hasElevator === 'boolean' &&
    typeof access.alleyDistanceMeters === 'number'
  );
}

/**
 * Evaluates whether a booking document has full operational & pricing details
 * (coordinates, vehicle tier, and access details at both endpoints).
 */
export function computeBookingCompleteness(input: BookingCompletenessInput): BookingCompleteness {
  const hasCoords =
    typeof input.pickupLat === 'number' &&
    typeof input.pickupLng === 'number' &&
    typeof input.dropoffLat === 'number' &&
    typeof input.dropoffLng === 'number';

  if (
    hasCoords &&
    Boolean(input.vehicleTier) &&
    hasAccessDetails(input.pickupAccess) &&
    hasAccessDetails(input.dropoffAccess)
  ) {
    return BookingCompleteness.COMPLETE;
  }

  return BookingCompleteness.INCOMPLETE;
}

/**
 * Validates symmetric 2-way BookingStatus transitions between Customer and Coordinator.
 * - Customer creates -> CREATED; Coordinator confirms -> CONFIRMED.
 * - Coordinator creates/submits on behalf -> PENDING_CUSTOMER_CONFIRM; Customer confirms -> CONFIRMED.
 * - Customer edits a PENDING_CUSTOMER_CONFIRM booking -> CREATED (requires Coordinator re-confirm).
 * - Coordinator edits a CREATED booking -> PENDING_CUSTOMER_CONFIRM (requires Customer confirm).
 */
export function canTransitionBooking(
  currentStatus: BookingStatus,
  targetStatus: BookingStatus,
  actorRole: BookingActorRole
): TransitionValidationResult {
  if (currentStatus === targetStatus) {
    return { allowed: false, reason: `Booking is already in state ${currentStatus}` };
  }

  if (currentStatus === BookingStatus.CANCELLED || currentStatus === BookingStatus.CONVERTED) {
    return { allowed: false, reason: `Cannot transition booking from terminal state ${currentStatus}` };
  }

  if (targetStatus === BookingStatus.CANCELLED) {
    return { allowed: true };
  }

  if (currentStatus === BookingStatus.CREATED) {
    if (targetStatus === BookingStatus.CONFIRMED && actorRole === BookingActorRole.COORDINATOR) {
      return { allowed: true };
    }
    if (
      targetStatus === BookingStatus.PENDING_CUSTOMER_CONFIRM &&
      actorRole === BookingActorRole.COORDINATOR
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Transition from CREATED to ${targetStatus} is not allowed for ${actorRole}`,
    };
  }

  if (currentStatus === BookingStatus.PENDING_CUSTOMER_CONFIRM) {
    if (targetStatus === BookingStatus.CONFIRMED && actorRole === BookingActorRole.CUSTOMER) {
      return { allowed: true };
    }
    if (targetStatus === BookingStatus.CREATED && actorRole === BookingActorRole.CUSTOMER) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Transition from PENDING_CUSTOMER_CONFIRM to ${targetStatus} is not allowed for ${actorRole}`,
    };
  }

  if (currentStatus === BookingStatus.CONFIRMED) {
    if (targetStatus === BookingStatus.CONVERTED && actorRole === BookingActorRole.COORDINATOR) {
      return { allowed: true };
    }
    if (targetStatus === BookingStatus.CREATED && actorRole === BookingActorRole.CUSTOMER) {
      return { allowed: true };
    }
    if (
      targetStatus === BookingStatus.PENDING_CUSTOMER_CONFIRM &&
      actorRole === BookingActorRole.COORDINATOR
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Transition from CONFIRMED to ${targetStatus} is not allowed for ${actorRole}`,
    };
  }

  return { allowed: false, reason: `Unhandled booking state ${currentStatus}` };
}
