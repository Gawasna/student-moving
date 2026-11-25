export const StaffRole = {
  STAFF: 'STAFF',
  COORDINATOR: 'COORDINATOR',
} as const;
export type StaffRole = (typeof StaffRole)[keyof typeof StaffRole];

export const StaffStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;
export type StaffStatus = (typeof StaffStatus)[keyof typeof StaffStatus];

export const BookingStatus = {
  CREATED: 'CREATED',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  CONVERTED: 'CONVERTED',
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export const JobStatus = {
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  PICKUP_COMPLETED: 'PICKUP_COMPLETED',
  IN_TRANSIT: 'IN_TRANSIT',
  DELIVERY_INSPECTION: 'DELIVERY_INSPECTION',
  COMPLETED: 'COMPLETED',
  ABANDONED: 'ABANDONED',
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const InspectionCheckpoint = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
} as const;
export type InspectionCheckpoint = (typeof InspectionCheckpoint)[keyof typeof InspectionCheckpoint];

export const ItemCondition = {
  GOOD: 'GOOD',
  MINOR_DAMAGE: 'MINOR_DAMAGE',
  DAMAGED: 'DAMAGED',
  UNKNOWN: 'UNKNOWN',
} as const;
export type ItemCondition = (typeof ItemCondition)[keyof typeof ItemCondition];

export const EvidenceType = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
  DAMAGE: 'DAMAGE',
  OTHER: 'OTHER',
} as const;
export type EvidenceType = (typeof EvidenceType)[keyof typeof EvidenceType];

export const SyncStatus = {
  LOCAL: 'LOCAL',
  PENDING_SYNC: 'PENDING_SYNC',
  SYNCING: 'SYNCING',
  SYNCED: 'SYNCED',
  FAILED: 'FAILED',
  PENDING_RETRY: 'PENDING_RETRY',
  CONFLICT: 'CONFLICT',
} as const;
export type SyncStatus = (typeof SyncStatus)[keyof typeof SyncStatus];
